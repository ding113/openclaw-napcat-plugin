import { WebSocketServer, WebSocket } from "ws";
import type { AddressInfo } from "net";

export interface MockWsServer {
  url: string;
  wss: WebSocketServer;
  clients: Set<WebSocket>;
  broadcast(data: unknown): void;
  respondToNext(handler: (req: unknown, ws: WebSocket) => unknown): void;
  close(): Promise<void>;
}

export function createMockWsServer(): Promise<MockWsServer> {
  return new Promise((resolve, reject) => {
    const wss = new WebSocketServer({ port: 0 });
    const clients = new Set<WebSocket>();

    wss.on("error", reject);
    wss.on("listening", () => {
      const addr = wss.address() as AddressInfo;
      const url = `ws://127.0.0.1:${addr.port}`;

      wss.on("connection", (ws) => {
        clients.add(ws);
        ws.on("close", () => clients.delete(ws));
      });

      resolve({
        url,
        wss,
        clients,
        broadcast(data: unknown) {
          const msg = JSON.stringify(data);
          for (const client of clients) {
            if (client.readyState === WebSocket.OPEN) {
              client.send(msg);
            }
          }
        },
        respondToNext(handler: (req: unknown, ws: WebSocket) => unknown) {
          const onConn = (ws: WebSocket) => {
            ws.once("message", (raw) => {
              wss.off("connection", onConn);
              const req = JSON.parse(raw.toString()) as unknown;
              const resp = handler(req, ws);
              if (resp !== undefined) ws.send(JSON.stringify(resp));
            });
          };
          for (const client of clients) {
            client.once("message", (raw) => {
              const req = JSON.parse(raw.toString()) as unknown;
              const resp = handler(req, client);
              if (resp !== undefined) client.send(JSON.stringify(resp));
            });
          }
          wss.on("connection", onConn);
        },
        close(): Promise<void> {
          return new Promise((res) => {
            for (const c of clients) c.terminate();
            wss.close(() => res());
          });
        },
      });
    });
  });
}

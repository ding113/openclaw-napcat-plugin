import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createMockWsServer, type MockWsServer } from "./helpers/mock-ws.js";
import {
  makeGroupMessage,
  makeApiResponse,
} from "./helpers/mock-onebot.js";
import { OneBotClient } from "../onebot-client.js";
import type {
  OneBotEvent,
  OneBotHeartbeatMetaEvent,
} from "../onebot-types.js";

let server: MockWsServer;

beforeEach(async () => {
  server = await createMockWsServer();
});

afterEach(async () => {
  await server.close();
});

describe("OneBotClient", () => {
  it("connects to WS server and state becomes 'connected'", async () => {
    const client = new OneBotClient();
    expect(client.state).toBe("disconnected");

    await client.connect(server.url);
    expect(client.state).toBe("connected");

    await client.disconnect();
  });

  it("receives message events via onEvent callback", async () => {
    const client = new OneBotClient();
    const events: OneBotEvent[] = [];
    client.onEvent((e) => events.push(e));

    await client.connect(server.url);

    const msg = makeGroupMessage();
    server.broadcast(msg);

    // Wait for message delivery
    await vi.waitFor(() => expect(events).toHaveLength(1));
    expect(events[0]).toMatchObject({ post_type: "message", message_type: "group" });

    await client.disconnect();
  });

  it("callApi sends request and returns response matched by echo", async () => {
    const client = new OneBotClient();
    await client.connect(server.url);

    server.respondToNext((req: any, ws) => {
      return makeApiResponse(req.echo, { user_id: 123, nickname: "Bot" });
    });

    const result = await client.callApi<{ user_id: number; nickname: string }>(
      "get_login_info",
      {}
    );
    expect(result).toEqual({ user_id: 123, nickname: "Bot" });

    await client.disconnect();
  });

  it("callApi rejects after timeout", async () => {
    // Connect with real timers first, then switch to fake
    const client = new OneBotClient({ apiTimeoutMs: 5000 });
    await client.connect(server.url);

    vi.useFakeTimers();
    try {
      const promise = client.callApi("get_login_info", {});

      // Attach rejection handler BEFORE advancing timers to avoid unhandled rejection
      const resultPromise = expect(promise).rejects.toThrow(/timeout/i);

      await vi.advanceTimersByTimeAsync(5001);

      await resultPromise;
    } finally {
      vi.useRealTimers();
    }

    await client.disconnect();
  });

  it("callApi rejects when not connected", async () => {
    const client = new OneBotClient();
    await expect(client.callApi("get_login_info", {})).rejects.toThrow(
      /not connected/i
    );
  });

  it("callApi rejects on retcode != 0", async () => {
    const client = new OneBotClient();
    await client.connect(server.url);

    server.respondToNext((req: any) => {
      return makeApiResponse(req.echo, null, 1400);
    });

    await expect(
      client.callApi("send_msg", { message: "test" })
    ).rejects.toThrow();

    await client.disconnect();
  });

  it("reconnects after server close with exponential backoff", async () => {
    const log = vi.fn();
    const client = new OneBotClient({
      reconnect: { maxRetries: 3, baseDelayMs: 50, maxDelayMs: 500 },
      log,
    });

    await client.connect(server.url);
    expect(client.state).toBe("connected");

    // Close all server-side sockets to trigger reconnect
    for (const c of server.clients) c.close();

    // Wait for reconnect
    await vi.waitFor(() => expect(client.state).toBe("connected"), {
      timeout: 3000,
    });

    await client.disconnect();
  });

  it("abort signal stops reconnection", async () => {
    const ac = new AbortController();
    const client = new OneBotClient({
      reconnect: { maxRetries: 10, baseDelayMs: 50, maxDelayMs: 500 },
      signal: ac.signal,
    });

    await client.connect(server.url);

    // Close server to trigger reconnect attempts
    await server.close();

    // Abort before reconnect succeeds
    ac.abort();

    // Give time for abort to propagate
    await new Promise((r) => setTimeout(r, 200));

    expect(client.state).toBe("disconnected");
  });

  it("disconnect sets state to 'disconnected'", async () => {
    const client = new OneBotClient();
    await client.connect(server.url);
    expect(client.state).toBe("connected");

    await client.disconnect();
    expect(client.state).toBe("disconnected");
  });

  it("heartbeat timeout triggers reconnect", async () => {
    const log = vi.fn();
    const client = new OneBotClient({
      reconnect: { maxRetries: 3, baseDelayMs: 50, maxDelayMs: 500 },
      log,
    });

    await client.connect(server.url);

    // Send a heartbeat with very short interval (100ms) so deadline is 200ms
    const heartbeat: OneBotHeartbeatMetaEvent = {
      post_type: "meta_event",
      meta_event_type: "heartbeat",
      status: { online: true, good: true },
      interval: 100,
      time: Math.floor(Date.now() / 1000),
      self_id: 111111111,
    };
    server.broadcast(heartbeat);

    // Wait for heartbeat timeout (2x interval = 200ms) to fire and log
    await vi.waitFor(
      () =>
        expect(log).toHaveBeenCalledWith(
          expect.stringContaining("heartbeat")
        ),
      { timeout: 2000 }
    );

    await client.disconnect();
  });

  it("multiple concurrent callApi calls resolve independently", async () => {
    const client = new OneBotClient();
    await client.connect(server.url);

    // Set up server to respond to each request
    const responses: Array<{ echo: string; action: string }> = [];
    for (const c of server.clients) {
      c.on("message", (raw) => {
        const req = JSON.parse(raw.toString());
        responses.push(req);
        const data =
          req.action === "get_login_info"
            ? { user_id: 1, nickname: "A" }
            : { message_id: 99 };
        c.send(JSON.stringify(makeApiResponse(req.echo, data)));
      });
    }

    const [r1, r2] = await Promise.all([
      client.callApi<{ user_id: number }>("get_login_info", {}),
      client.callApi<{ message_id: number }>("send_msg", { message: "hi" }),
    ]);

    expect(r1).toEqual({ user_id: 1, nickname: "A" });
    expect(r2).toEqual({ message_id: 99 });
    expect(responses).toHaveLength(2);

    await client.disconnect();
  });

  it("token is sent in Authorization header", async () => {
    // Create a new server to capture upgrade headers
    const headerServer = await createMockWsServer();
    let authHeader: string | undefined;

    headerServer.wss.on("headers", (_headers, req) => {
      authHeader = req.headers["authorization"];
    });

    const client = new OneBotClient();
    await client.connect(headerServer.url, "my-secret-token");

    expect(authHeader).toBe("Bearer my-secret-token");

    await client.disconnect();
    await headerServer.close();
  });
});

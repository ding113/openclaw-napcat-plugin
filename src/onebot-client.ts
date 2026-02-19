import WebSocket from "ws";
import type {
  OneBotEvent,
  OneBotApiRequest,
  OneBotApiResponse,
  OneBotHeartbeatMetaEvent,
} from "./onebot-types.js";

export type ConnectionState =
  | "connecting"
  | "connected"
  | "disconnecting"
  | "disconnected";

export interface OneBotClientOptions {
  reconnect?: {
    maxRetries?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
  };
  apiTimeoutMs?: number;
  log?: (...args: unknown[]) => void;
  signal?: AbortSignal;
}

interface PendingCall {
  resolve: (data: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class OneBotClient {
  private _state: ConnectionState = "disconnected";
  private _ws: WebSocket | null = null;
  private _url = "";
  private _token?: string;
  private _echoCounter = 0;
  private _pendingCalls = new Map<string, PendingCall>();
  private _eventHandlers: Array<(event: OneBotEvent) => void> = [];
  private _reconnectAttempt = 0;
  private _reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private _heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
  private _heartbeatIntervalMs = 0;
  private _lastHeartbeat = 0;
  private _intentionalClose = false;

  private readonly _maxRetries: number;
  private readonly _baseDelayMs: number;
  private readonly _maxDelayMs: number;
  private readonly _apiTimeoutMs: number;
  private readonly _log: (...args: unknown[]) => void;
  private readonly _signal?: AbortSignal;

  constructor(opts: OneBotClientOptions = {}) {
    const rc = opts.reconnect ?? {};
    this._maxRetries = rc.maxRetries ?? -1;
    this._baseDelayMs = rc.baseDelayMs ?? 1000;
    this._maxDelayMs = rc.maxDelayMs ?? 30000;
    this._apiTimeoutMs = opts.apiTimeoutMs ?? 30000;
    this._log = opts.log ?? (() => {});
    this._signal = opts.signal;

    if (this._signal) {
      this._signal.addEventListener("abort", () => this._onAbort(), {
        once: true,
      });
    }
  }

  get state(): ConnectionState {
    return this._state;
  }

  connect(url: string, token?: string): Promise<void> {
    this._url = url;
    this._token = token;
    this._intentionalClose = false;
    this._reconnectAttempt = 0;
    return this._doConnect();
  }

  disconnect(): Promise<void> {
    this._intentionalClose = true;
    this._state = "disconnecting";
    this._clearReconnectTimer();
    this._clearHeartbeatTimer();
    this._rejectAllPending(new Error("Client disconnecting"));

    return new Promise<void>((resolve) => {
      if (!this._ws || this._ws.readyState === WebSocket.CLOSED) {
        this._state = "disconnected";
        this._ws = null;
        resolve();
        return;
      }
      this._ws.once("close", () => {
        this._state = "disconnected";
        this._ws = null;
        resolve();
      });
      this._ws.close();
    });
  }

  callApi<T>(
    action: string,
    params: Record<string, unknown>
  ): Promise<T> {
    if (this._state !== "connected" || !this._ws) {
      return Promise.reject(new Error("Not connected"));
    }

    const echo = String(++this._echoCounter);
    const req: OneBotApiRequest = { action, params, echo };

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this._pendingCalls.delete(echo);
        reject(new Error(`API call "${action}" timeout after ${this._apiTimeoutMs}ms`));
      }, this._apiTimeoutMs);

      this._pendingCalls.set(echo, {
        resolve: resolve as (data: unknown) => void,
        reject,
        timer,
      });

      this._ws!.send(JSON.stringify(req));
    });
  }

  onEvent(handler: (event: OneBotEvent) => void): void {
    this._eventHandlers.push(handler);
  }

  // --- private ---

  private _doConnect(): Promise<void> {
    if (this._signal?.aborted) {
      this._state = "disconnected";
      return Promise.reject(new Error("Aborted"));
    }

    this._state = "connecting";
    const headers: Record<string, string> = {};
    if (this._token) {
      headers["Authorization"] = `Bearer ${this._token}`;
    }

    return new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(this._url, { headers });
      this._ws = ws;

      ws.on("open", () => {
        this._state = "connected";
        this._reconnectAttempt = 0;
        this._log("connected to", this._url);
        resolve();
      });

      ws.on("message", (raw) => {
        this._handleMessage(raw.toString());
      });

      ws.on("close", () => {
        if (this._state === "disconnecting" || this._intentionalClose) {
          return;
        }
        this._state = "disconnected";
        this._clearHeartbeatTimer();
        this._log("connection closed, scheduling reconnect");
        this._scheduleReconnect();
      });

      ws.on("error", (err) => {
        this._log("ws error:", err.message);
        if (this._state === "connecting") {
          reject(err);
        }
      });
    });
  }

  private _handleMessage(raw: string): void {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    // API response matching
    if (data.echo !== undefined) {
      const pending = this._pendingCalls.get(String(data.echo));
      if (pending) {
        this._pendingCalls.delete(String(data.echo));
        clearTimeout(pending.timer);
        const resp = data as unknown as OneBotApiResponse;
        if (resp.retcode !== 0) {
          pending.reject(
            new Error(
              `API error: retcode=${resp.retcode} msg=${resp.msg ?? ""} wording=${resp.wording ?? ""}`
            )
          );
        } else {
          pending.resolve(resp.data);
        }
      }
      return;
    }

    // Event dispatch
    if (data.post_type) {
      // Heartbeat tracking
      if (
        data.post_type === "meta_event" &&
        data.meta_event_type === "heartbeat"
      ) {
        this._handleHeartbeat(data as unknown as OneBotHeartbeatMetaEvent);
      }

      for (const handler of this._eventHandlers) {
        handler(data as unknown as OneBotEvent);
      }
    }
  }

  private _handleHeartbeat(hb: OneBotHeartbeatMetaEvent): void {
    this._lastHeartbeat = Date.now();
    this._heartbeatIntervalMs = hb.interval;

    this._clearHeartbeatTimer();
    const deadline = this._heartbeatIntervalMs * 2;
    this._heartbeatTimer = setTimeout(() => {
      this._log("heartbeat timeout, reconnecting");
      this._ws?.terminate();
    }, deadline);
  }

  private _scheduleReconnect(): void {
    if (this._intentionalClose || this._signal?.aborted) {
      this._state = "disconnected";
      return;
    }

    if (
      this._maxRetries >= 0 &&
      this._reconnectAttempt >= this._maxRetries
    ) {
      this._log("max reconnect retries reached");
      this._state = "disconnected";
      return;
    }

    const delay = Math.min(
      this._baseDelayMs * Math.pow(2, this._reconnectAttempt),
      this._maxDelayMs
    );
    this._reconnectAttempt++;
    this._log(`reconnecting in ${delay}ms (attempt ${this._reconnectAttempt})`);

    this._reconnectTimer = setTimeout(() => {
      this._reconnectTimer = null;
      this._doConnect().catch(() => {
        // connect failed, close handler will schedule next retry
      });
    }, delay);
  }

  private _clearReconnectTimer(): void {
    if (this._reconnectTimer) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
  }

  private _clearHeartbeatTimer(): void {
    if (this._heartbeatTimer) {
      clearTimeout(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
  }

  private _rejectAllPending(err: Error): void {
    for (const [echo, pending] of this._pendingCalls) {
      clearTimeout(pending.timer);
      pending.reject(err);
    }
    this._pendingCalls.clear();
  }

  private _onAbort(): void {
    this._intentionalClose = true;
    this._clearReconnectTimer();
    this._clearHeartbeatTimer();
    this._rejectAllPending(new Error("Aborted"));
    if (this._ws) {
      this._ws.close();
    }
    this._state = "disconnected";
  }
}

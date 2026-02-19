import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import type { OneBotEvent } from "../onebot-types.js";
import type { NapcatMessageContext, ResolvedNapcatAccount } from "../types.js";
import { NapcatConfigSchema } from "../config-schema.js";

// --- Mocks ---

const mockConnect = vi.fn().mockResolvedValue(undefined);
const mockDisconnect = vi.fn().mockResolvedValue(undefined);
const mockOnEvent = vi.fn();
const mockCallApi = vi.fn();
let mockState: string = "disconnected";

vi.mock("../onebot-client.js", () => ({
  OneBotClient: vi.fn().mockImplementation(() => ({
    connect: mockConnect,
    disconnect: mockDisconnect,
    onEvent: mockOnEvent,
    callApi: mockCallApi,
    get state() {
      return mockState;
    },
  })),
}));

vi.mock("../bot.js", () => ({
  handleOneBotEvent: vi.fn(),
}));

vi.mock("../events.js", () => ({
  handleNoticeEvent: vi.fn(),
}));

vi.mock("../send.js", () => ({
  getLoginInfo: vi.fn().mockResolvedValue({ user_id: 12345, nickname: "TestBot" }),
}));

vi.mock("../dedup.js", () => ({
  MessageDedup: vi.fn().mockImplementation(() => ({
    isDuplicate: vi.fn().mockReturnValue(false),
    destroy: vi.fn(),
  })),
}));

vi.mock("../keyword.js", () => ({
  KeywordMatcher: vi.fn().mockImplementation(() => ({
    matches: vi.fn().mockReturnValue(false),
    patternCount: 0,
  })),
}));

vi.mock("../throttle.js", () => ({
  MessageThrottle: vi.fn().mockImplementation(() => ({
    onFlush: vi.fn(),
    enqueue: vi.fn(),
    destroy: vi.fn(),
  })),
}));

vi.mock("../context.js", () => ({
  GroupMemberCache: vi.fn().mockImplementation(() => ({
    get: vi.fn().mockReturnValue(null),
    set: vi.fn(),
    clear: vi.fn(),
  })),
}));

import { OneBotClient } from "../onebot-client.js";
import { handleOneBotEvent } from "../bot.js";
import { handleNoticeEvent } from "../events.js";
import { getLoginInfo } from "../send.js";
import { MessageDedup } from "../dedup.js";
import { KeywordMatcher } from "../keyword.js";
import { MessageThrottle } from "../throttle.js";
import { GroupMemberCache } from "../context.js";
import { startMonitor, stopMonitor } from "../monitor.js";

function makeAccount(overrides: Partial<ResolvedNapcatAccount> = {}): ResolvedNapcatAccount {
  return {
    accountId: "acc-1",
    enabled: true,
    configured: true,
    config: NapcatConfigSchema.parse({
      wsUrl: "ws://127.0.0.1:3001",
      token: "secret-token",
      allowGroups: ["123"],
      keywordTriggers: [{ pattern: "hello" }],
      throttle: { debounceMs: 2000, maxQueueSize: 5 },
      reconnect: { maxRetries: 3, baseDelayMs: 500, maxDelayMs: 10000 },
    }),
    ...overrides,
  };
}

function makeDeps() {
  return {
    log: vi.fn(),
    onMessage: vi.fn(),
  };
}

describe("monitor", () => {
  let account: ResolvedNapcatAccount;
  let deps: ReturnType<typeof makeDeps>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockState = "disconnected";
    account = makeAccount();
    deps = makeDeps();
  });

  // --- startMonitor ---

  describe("startMonitor", () => {
    it("creates OneBotClient with reconnect options and signal", async () => {
      const ac = new AbortController();
      await startMonitor(account, deps, ac.signal);

      expect(OneBotClient).toHaveBeenCalledOnce();
      const ctorArg = (OneBotClient as unknown as Mock).mock.calls[0][0];
      expect(ctorArg.reconnect).toEqual({
        maxRetries: 3,
        baseDelayMs: 500,
        maxDelayMs: 10000,
      });
      expect(ctorArg.signal).toBeInstanceOf(AbortSignal);
      expect(ctorArg.log).toBe(deps.log);
      ac.abort();
    });

    it("connects to wsUrl with token", async () => {
      await startMonitor(account, deps);

      expect(mockConnect).toHaveBeenCalledWith("ws://127.0.0.1:3001", "secret-token");
    });

    it("connects without token when not configured", async () => {
      account = makeAccount({
        config: NapcatConfigSchema.parse({
          wsUrl: "ws://localhost:3001",
        }),
      });
      await startMonitor(account, deps);

      expect(mockConnect).toHaveBeenCalledWith("ws://localhost:3001", undefined);
    });

    it("calls getLoginInfo after connect and logs selfId", async () => {
      await startMonitor(account, deps);

      expect(getLoginInfo).toHaveBeenCalledOnce();
      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("12345"),
      );
    });

    it("registers event handler on client", async () => {
      await startMonitor(account, deps);

      expect(mockOnEvent).toHaveBeenCalledOnce();
      expect(typeof mockOnEvent.mock.calls[0][0]).toBe("function");
    });

    it("creates MessageDedup instance", async () => {
      await startMonitor(account, deps);

      expect(MessageDedup).toHaveBeenCalledOnce();
    });

    it("creates KeywordMatcher with config patterns", async () => {
      await startMonitor(account, deps);

      expect(KeywordMatcher).toHaveBeenCalledOnce();
      expect((KeywordMatcher as unknown as Mock).mock.calls[0][0]).toEqual([
        { pattern: "hello", flags: "i" },
      ]);
    });

    it("creates MessageThrottle with config options", async () => {
      await startMonitor(account, deps);

      expect(MessageThrottle).toHaveBeenCalledOnce();
      expect((MessageThrottle as unknown as Mock).mock.calls[0][0]).toEqual({
        debounceMs: 2000,
        maxQueueSize: 5,
      });
    });

    it("creates GroupMemberCache", async () => {
      await startMonitor(account, deps);

      expect(GroupMemberCache).toHaveBeenCalledOnce();
    });

    it("returns MonitorHandle with all components", async () => {
      const handle = await startMonitor(account, deps);

      expect(handle.client).toBeDefined();
      expect(handle.dedup).toBeDefined();
      expect(handle.throttle).toBeDefined();
      expect(handle.memberCache).toBeDefined();
      expect(typeof handle.stop).toBe("function");
    });
  });

  // --- event routing ---

  describe("event routing", () => {
    it("routes message events to handleOneBotEvent", async () => {
      await startMonitor(account, deps);

      const handler = mockOnEvent.mock.calls[0][0] as (event: OneBotEvent) => void;
      const messageEvent: OneBotEvent = {
        post_type: "message",
        message_type: "group",
        sub_type: "normal",
        message_id: 1,
        group_id: 123,
        user_id: 456,
        anonymous: null,
        message: [{ type: "text", data: { text: "hi" } }],
        raw_message: "hi",
        font: 0,
        sender: { user_id: 456, nickname: "User" },
        time: 0,
        self_id: 12345,
      };

      handler(messageEvent);

      expect(handleOneBotEvent).toHaveBeenCalledOnce();
      const callArgs = (handleOneBotEvent as unknown as Mock).mock.calls[0];
      expect(callArgs[0]).toBe(messageEvent);
      // BotDeps should contain selfId from login info
      expect(callArgs[1].selfId).toBe(12345);
      expect(callArgs[1].config).toBe(account.config);
      expect(callArgs[1].log).toBe(deps.log);
      expect(callArgs[1].onMessage).toBe(deps.onMessage);
    });

    it("routes notice events to handleNoticeEvent", async () => {
      await startMonitor(account, deps);

      const handler = mockOnEvent.mock.calls[0][0] as (event: OneBotEvent) => void;
      const noticeEvent: OneBotEvent = {
        post_type: "notice",
        notice_type: "group_ban",
        sub_type: "ban",
        group_id: 999,
        operator_id: 1,
        user_id: 12345,
        duration: 60,
        time: 0,
        self_id: 12345,
      };

      handler(noticeEvent);

      expect(handleNoticeEvent).toHaveBeenCalledOnce();
      const callArgs = (handleNoticeEvent as unknown as Mock).mock.calls[0];
      expect(callArgs[0]).toBe(noticeEvent);
      expect(callArgs[1].selfId).toBe(12345);
      expect(callArgs[1].log).toBe(deps.log);
    });

    it("ignores meta_event events", async () => {
      await startMonitor(account, deps);

      const handler = mockOnEvent.mock.calls[0][0] as (event: OneBotEvent) => void;
      const metaEvent: OneBotEvent = {
        post_type: "meta_event",
        meta_event_type: "heartbeat",
        status: { online: true, good: true },
        interval: 5000,
        time: 0,
        self_id: 12345,
      };

      handler(metaEvent);

      expect(handleOneBotEvent).not.toHaveBeenCalled();
      expect(handleNoticeEvent).not.toHaveBeenCalled();
    });

    it("uses selfId from config when getLoginInfo fails", async () => {
      (getLoginInfo as unknown as Mock).mockRejectedValueOnce(new Error("network"));
      account = makeAccount({
        selfId: "99999",
        config: NapcatConfigSchema.parse({
          wsUrl: "ws://127.0.0.1:3001",
          selfId: "99999",
        }),
      });

      await startMonitor(account, deps);

      const handler = mockOnEvent.mock.calls[0][0] as (event: OneBotEvent) => void;
      const messageEvent: OneBotEvent = {
        post_type: "message",
        message_type: "private",
        sub_type: "friend",
        message_id: 1,
        user_id: 456,
        message: [{ type: "text", data: { text: "hi" } }],
        raw_message: "hi",
        font: 0,
        sender: { user_id: 456, nickname: "User" },
        time: 0,
        self_id: 99999,
      };

      handler(messageEvent);

      const callArgs = (handleOneBotEvent as unknown as Mock).mock.calls[0];
      expect(callArgs[1].selfId).toBe(99999);
    });
  });

  // --- stopMonitor ---

  describe("stopMonitor", () => {
    it("disconnects client and cleans up all resources", async () => {
      const handle = await startMonitor(account, deps);

      await stopMonitor(handle);

      expect(mockDisconnect).toHaveBeenCalledOnce();
      expect(handle.dedup.destroy).toHaveBeenCalledOnce();
      expect(handle.throttle.destroy).toHaveBeenCalledOnce();
      expect(handle.memberCache.clear).toHaveBeenCalledOnce();
    });
  });

  // --- abort signal ---

  describe("abort signal", () => {
    it("stop function aborts the internal controller", async () => {
      const handle = await startMonitor(account, deps);

      const ctorArg = (OneBotClient as unknown as Mock).mock.calls[0][0];
      const internalSignal = ctorArg.signal as AbortSignal;
      expect(internalSignal.aborted).toBe(false);

      await handle.stop();

      expect(internalSignal.aborted).toBe(true);
    });

    it("external signal abort triggers cleanup", async () => {
      const ac = new AbortController();
      const handle = await startMonitor(account, deps, ac.signal);

      const ctorArg = (OneBotClient as unknown as Mock).mock.calls[0][0];
      const internalSignal = ctorArg.signal as AbortSignal;

      ac.abort();

      expect(internalSignal.aborted).toBe(true);
    });
  });
});

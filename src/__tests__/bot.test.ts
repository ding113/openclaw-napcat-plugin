import { describe, it, expect, vi, beforeEach } from "vitest";
import { handleOneBotEvent } from "../bot.js";
import { MessageDedup } from "../dedup.js";
import { KeywordMatcher } from "../keyword.js";
import { NapcatConfigSchema } from "../config-schema.js";
import { makeGroupMessage, makePrivateMessage } from "./helpers/mock-onebot.js";
import type { NapcatConfig, NapcatMessageContext } from "../types.js";
import type { OneBotEvent, OneBotSegment } from "../onebot-types.js";

interface BotDeps {
  selfId: number;
  config: NapcatConfig;
  dedup: MessageDedup;
  keywordMatcher: KeywordMatcher;
  log: (...args: unknown[]) => void;
  onMessage: (ctx: NapcatMessageContext) => void;
}

function makeDeps(overrides: Partial<BotDeps> = {}): BotDeps {
  return {
    selfId: 111111111,
    config: NapcatConfigSchema.parse({
      allowGroups: ["123456789"],
      requireMention: true,
    }),
    dedup: new MessageDedup(),
    keywordMatcher: new KeywordMatcher([]),
    log: vi.fn(),
    onMessage: vi.fn(),
    ...overrides,
  };
}

describe("handleOneBotEvent", () => {
  let deps: BotDeps;

  beforeEach(() => {
    deps = makeDeps();
  });

  // --- Routing ---

  it("routes message event to handleMessage pipeline", () => {
    const event = makeGroupMessage({
      message: [
        { type: "at", data: { qq: "111111111" } },
        { type: "text", data: { text: "hi" } },
      ],
    });
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();
  });

  it("ignores notice events", () => {
    const event: OneBotEvent = {
      post_type: "notice",
      notice_type: "group_recall",
      group_id: 123456789,
      user_id: 987654321,
      operator_id: 987654321,
      message_id: 99999,
      time: Math.floor(Date.now() / 1000),
      self_id: 111111111,
    };
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).not.toHaveBeenCalled();
  });

  it("ignores meta_event events", () => {
    const event: OneBotEvent = {
      post_type: "meta_event",
      meta_event_type: "heartbeat",
      status: { online: true, good: true },
      interval: 5000,
      time: Math.floor(Date.now() / 1000),
      self_id: 111111111,
    };
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).not.toHaveBeenCalled();
  });

  // --- Self-message filter ---

  it("filters self messages (user_id === selfId)", () => {
    const event = makeGroupMessage({ user_id: 111111111 });
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).not.toHaveBeenCalled();
  });

  // --- Dedup filter ---

  it("filters duplicate messages", () => {
    const event = makeGroupMessage({
      message: [
        { type: "at", data: { qq: "111111111" } },
        { type: "text", data: { text: "hi" } },
      ],
    });
    // First call passes
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();

    // Same message_id again is duplicate
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce(); // still 1
  });

  // --- Group message policy ---

  it("group message: dispatches when mentioned", () => {
    const event = makeGroupMessage({
      message: [
        { type: "at", data: { qq: "111111111" } },
        { type: "text", data: { text: "hello" } },
      ],
    });
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();
  });

  it("group message: dispatches when keyword triggered", () => {
    deps = makeDeps({
      keywordMatcher: new KeywordMatcher([{ pattern: "trigger" }]),
    });
    const event = makeGroupMessage({
      message: [{ type: "text", data: { text: "trigger me" } }],
    });
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();
  });

  it("group message: rejects when not mentioned and requireMention=true", () => {
    const event = makeGroupMessage({
      message: [{ type: "text", data: { text: "hello" } }],
    });
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).not.toHaveBeenCalled();
  });

  it("group message: dispatches when requireMention=false", () => {
    deps = makeDeps({
      config: NapcatConfigSchema.parse({
        allowGroups: ["123456789"],
        requireMention: false,
      }),
    });
    const event = makeGroupMessage({
      message: [{ type: "text", data: { text: "hello" } }],
    });
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();
  });

  it("group message: rejects when group not in allowGroups", () => {
    deps = makeDeps({
      config: NapcatConfigSchema.parse({
        allowGroups: ["999999999"],
        requireMention: false,
      }),
    });
    const event = makeGroupMessage({
      group_id: 123456789,
      message: [{ type: "text", data: { text: "hello" } }],
    });
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).not.toHaveBeenCalled();
  });

  // --- Private message policy ---

  it("private message: dispatches when user allowed", () => {
    deps = makeDeps({
      config: NapcatConfigSchema.parse({
        allowUsers: ["987654321"],
      }),
    });
    const event = makePrivateMessage({ user_id: 987654321 });
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();
  });

  it("private message: dispatches when allowUsers is empty (all allowed)", () => {
    deps = makeDeps({
      config: NapcatConfigSchema.parse({ allowUsers: [] }),
    });
    const event = makePrivateMessage();
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();
  });

  it("private message: rejects when user not in allowUsers", () => {
    deps = makeDeps({
      config: NapcatConfigSchema.parse({
        allowUsers: ["555555555"],
      }),
    });
    const event = makePrivateMessage({ user_id: 987654321 });
    handleOneBotEvent(event, deps);
    expect(deps.onMessage).not.toHaveBeenCalled();
  });

  // --- Context building ---

  it("builds correct NapcatMessageContext from group event", () => {
    const now = Math.floor(Date.now() / 1000);
    const segments: OneBotSegment[] = [
      { type: "at", data: { qq: "111111111" } },
      { type: "text", data: { text: "hello world" } },
      { type: "image", data: { file: "abc.jpg", url: "https://example.com/abc.jpg" } },
      { type: "face", data: { id: "178" } },
      { type: "reply", data: { id: "12345", seq: "67" } },
    ];
    const event = makeGroupMessage({
      message_id: 42,
      group_id: 123456789,
      user_id: 987654321,
      message: segments,
      sender: {
        user_id: 987654321,
        nickname: "Alice",
        card: "AliceCard",
        role: "admin",
      },
      time: now,
    });

    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();

    const ctx = (deps.onMessage as ReturnType<typeof vi.fn>).mock.calls[0][0] as NapcatMessageContext;
    expect(ctx.messageId).toBe(42);
    expect(ctx.userId).toBe("987654321");
    expect(ctx.groupId).toBe("123456789");
    expect(ctx.nickname).toBe("Alice");
    expect(ctx.card).toBe("AliceCard");
    expect(ctx.role).toBe("admin");
    expect(ctx.messageType).toBe("group");
    expect(ctx.rawSegments).toBe(segments);
    expect(ctx.plainText).toBe("hello world");
    expect(ctx.replyToId).toBe(12345);
    expect(ctx.replyToSeq).toBe(67);
    expect(ctx.imageUrls).toEqual(["https://example.com/abc.jpg"]);
    expect(ctx.faceIds).toEqual([178]);
    expect(ctx.atTargets).toEqual(["111111111"]);
    expect(ctx.timestamp).toBe(now);
  });

  it("builds correct NapcatMessageContext from private event", () => {
    deps = makeDeps({
      config: NapcatConfigSchema.parse({ allowUsers: [] }),
    });
    const now = Math.floor(Date.now() / 1000);
    const event = makePrivateMessage({
      message_id: 77,
      user_id: 987654321,
      message: [{ type: "text", data: { text: "dm text" } }],
      sender: { user_id: 987654321, nickname: "Bob" },
      time: now,
    });

    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();

    const ctx = (deps.onMessage as ReturnType<typeof vi.fn>).mock.calls[0][0] as NapcatMessageContext;
    expect(ctx.messageId).toBe(77);
    expect(ctx.userId).toBe("987654321");
    expect(ctx.groupId).toBeUndefined();
    expect(ctx.nickname).toBe("Bob");
    expect(ctx.messageType).toBe("private");
    expect(ctx.plainText).toBe("dm text");
    expect(ctx.timestamp).toBe(now);
  });

  // --- Segment parsing ---

  it("parses segments correctly (text + image + at)", () => {
    deps = makeDeps({
      config: NapcatConfigSchema.parse({
        allowGroups: ["123456789"],
        requireMention: false,
      }),
    });
    const segments: OneBotSegment[] = [
      { type: "text", data: { text: "look at this " } },
      { type: "image", data: { file: "pic.png", url: "https://img.example.com/pic.png" } },
      { type: "at", data: { qq: "222222222" } },
    ];
    const event = makeGroupMessage({ message: segments });

    handleOneBotEvent(event, deps);
    expect(deps.onMessage).toHaveBeenCalledOnce();

    const ctx = (deps.onMessage as ReturnType<typeof vi.fn>).mock.calls[0][0] as NapcatMessageContext;
    expect(ctx.plainText).toBe("look at this ");
    expect(ctx.imageUrls).toEqual(["https://img.example.com/pic.png"]);
    expect(ctx.atTargets).toEqual(["222222222"]);
  });
});

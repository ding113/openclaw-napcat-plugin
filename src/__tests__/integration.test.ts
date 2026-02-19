import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createMockWsServer, type MockWsServer } from "./helpers/mock-ws.js";
import {
  makeGroupMessage,
  makePrivateMessage,
  makePokeNotice,
} from "./helpers/mock-onebot.js";
import { OneBotClient } from "../onebot-client.js";
import { handleOneBotEvent, type BotDeps } from "../bot.js";
import { handleNoticeEvent, type EventHandlerDeps } from "../events.js";
import { MessageDedup } from "../dedup.js";
import { KeywordMatcher } from "../keyword.js";
import { MessageThrottle } from "../throttle.js";
import { sendGroupMsg } from "../send.js";
import { NapcatConfigSchema } from "../config-schema.js";
import type { NapcatConfig, NapcatMessageContext } from "../types.js";
import type { OneBotApiRequest, OneBotSegment } from "../onebot-types.js";

const SELF_ID = 111111111;

function parseConfig(overrides: Record<string, unknown> = {}): NapcatConfig {
  return NapcatConfigSchema.parse(overrides);
}

function waitMs(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

describe("Integration", () => {
  let server: MockWsServer;
  let client: OneBotClient;
  let dedup: MessageDedup;

  beforeEach(async () => {
    server = await createMockWsServer();
    client = new OneBotClient({
      reconnect: { maxRetries: 0 },
      apiTimeoutMs: 2000,
    });
    dedup = new MessageDedup();
    await client.connect(server.url);
  });

  afterEach(async () => {
    dedup.destroy();
    await client.disconnect();
    await server.close();
  });

  // --- 1. Group message full pipeline ---

  it("delivers group message through full pipeline with correct context", async () => {
    const onMessage = vi.fn();
    const config = parseConfig({
      allowGroups: ["123456789"],
      requireMention: false,
    });
    const deps: BotDeps = {
      selfId: SELF_ID,
      config,
      dedup,
      keywordMatcher: new KeywordMatcher([]),
      log: vi.fn(),
      onMessage,
    };

    client.onEvent((event) => handleOneBotEvent(event, deps));

    const event = makeGroupMessage({
      message_id: 50001,
      group_id: 123456789,
      user_id: 987654321,
      message: [{ type: "text", data: { text: "hello world" } }],
      raw_message: "hello world",
      sender: {
        user_id: 987654321,
        nickname: "Alice",
        card: "AliceCard",
        role: "member",
      },
      time: 1700000000,
    });

    server.broadcast(event);
    await waitMs(50);

    expect(onMessage).toHaveBeenCalledOnce();
    const ctx: NapcatMessageContext = onMessage.mock.calls[0][0];
    expect(ctx.messageType).toBe("group");
    expect(ctx.groupId).toBe("123456789");
    expect(ctx.userId).toBe("987654321");
    expect(ctx.nickname).toBe("Alice");
    expect(ctx.plainText).toBe("hello world");
    expect(ctx.messageId).toBe(50001);
    expect(ctx.timestamp).toBe(1700000000);
  });

  // --- 2. Private message full pipeline ---

  it("delivers private message through full pipeline", async () => {
    const onMessage = vi.fn();
    const config = parseConfig({ allowUsers: [] });
    const deps: BotDeps = {
      selfId: SELF_ID,
      config,
      dedup,
      keywordMatcher: new KeywordMatcher([]),
      log: vi.fn(),
      onMessage,
    };

    client.onEvent((event) => handleOneBotEvent(event, deps));

    const event = makePrivateMessage({
      message_id: 50002,
      user_id: 555555555,
      message: [{ type: "text", data: { text: "private hello" } }],
      raw_message: "private hello",
      sender: { user_id: 555555555, nickname: "Bob" },
      time: 1700000001,
    });

    server.broadcast(event);
    await waitMs(50);

    expect(onMessage).toHaveBeenCalledOnce();
    const ctx: NapcatMessageContext = onMessage.mock.calls[0][0];
    expect(ctx.messageType).toBe("private");
    expect(ctx.groupId).toBeUndefined();
    expect(ctx.userId).toBe("555555555");
    expect(ctx.plainText).toBe("private hello");
  });

  // --- 3. Self message filtered ---

  it("filters out messages from self", async () => {
    const onMessage = vi.fn();
    const config = parseConfig({ requireMention: false });
    const deps: BotDeps = {
      selfId: SELF_ID,
      config,
      dedup,
      keywordMatcher: new KeywordMatcher([]),
      log: vi.fn(),
      onMessage,
    };

    client.onEvent((event) => handleOneBotEvent(event, deps));

    const event = makeGroupMessage({
      user_id: SELF_ID,
      sender: { user_id: SELF_ID, nickname: "Bot", role: "member" },
    });

    server.broadcast(event);
    await waitMs(50);

    expect(onMessage).not.toHaveBeenCalled();
  });

  // --- 4. Duplicate message filtered ---

  it("filters duplicate messages by message_id", async () => {
    const onMessage = vi.fn();
    const config = parseConfig({
      allowGroups: ["123456789"],
      requireMention: false,
    });
    const deps: BotDeps = {
      selfId: SELF_ID,
      config,
      dedup,
      keywordMatcher: new KeywordMatcher([]),
      log: vi.fn(),
      onMessage,
    };

    client.onEvent((event) => handleOneBotEvent(event, deps));

    const event = makeGroupMessage({ message_id: 60001 });

    server.broadcast(event);
    await waitMs(30);
    server.broadcast(event);
    await waitMs(30);

    expect(onMessage).toHaveBeenCalledOnce();
  });

  // --- 5. Group whitelist filtering ---

  it("rejects messages from non-whitelisted groups", async () => {
    const onMessage = vi.fn();
    const config = parseConfig({
      allowGroups: ["111"],
      requireMention: false,
    });
    const deps: BotDeps = {
      selfId: SELF_ID,
      config,
      dedup,
      keywordMatcher: new KeywordMatcher([]),
      log: vi.fn(),
      onMessage,
    };

    client.onEvent((event) => handleOneBotEvent(event, deps));

    const event = makeGroupMessage({ group_id: 222 });

    server.broadcast(event);
    await waitMs(50);

    expect(onMessage).not.toHaveBeenCalled();
  });

  // --- 6. Keyword trigger bypasses mention requirement ---

  it("allows group message when keyword matches even without mention", async () => {
    const onMessage = vi.fn();
    const config = parseConfig({
      allowGroups: ["123456789"],
      requireMention: true,
      keywordTriggers: [{ pattern: "help" }],
    });
    const deps: BotDeps = {
      selfId: SELF_ID,
      config,
      dedup,
      keywordMatcher: new KeywordMatcher(config.keywordTriggers),
      log: vi.fn(),
      onMessage,
    };

    client.onEvent((event) => handleOneBotEvent(event, deps));

    // No @bot segment, just text containing "help"
    const event = makeGroupMessage({
      message: [{ type: "text", data: { text: "I need help please" } }],
      raw_message: "I need help please",
    });

    server.broadcast(event);
    await waitMs(50);

    expect(onMessage).toHaveBeenCalledOnce();
    expect(onMessage.mock.calls[0][0].plainText).toBe("I need help please");
  });

  // --- 7. Outbound send via API ---

  it("sends group message through client and mock server receives it", async () => {
    const captured: OneBotApiRequest[] = [];

    // Set up mock server to capture and respond to API calls
    server.respondToNext((req, ws) => {
      const r = req as OneBotApiRequest;
      captured.push(r);
      return { status: "ok", retcode: 0, data: { message_id: 99999 }, echo: r.echo };
    });

    const result = await sendGroupMsg(client, 123456789, [
      { type: "text", data: { text: "bot reply" } },
    ]);

    expect(result.messageId).toBe(99999);
    expect(captured).toHaveLength(1);
    expect(captured[0].action).toBe("send_group_msg");
    expect(captured[0].params).toEqual({
      group_id: 123456789,
      message: [{ type: "text", data: { text: "bot reply" } }],
    });
  });

  // --- 8. Notice event: poke response ---

  it("responds to poke notice targeting bot with poke-back", async () => {
    const captured: OneBotApiRequest[] = [];

    server.respondToNext((req) => {
      const r = req as OneBotApiRequest;
      captured.push(r);
      return { status: "ok", retcode: 0, data: null, echo: r.echo };
    });

    const eventDeps: EventHandlerDeps = {
      selfId: SELF_ID,
      log: vi.fn(),
      client,
    };

    const pokeEvent = makePokeNotice({
      user_id: 987654321,
      target_id: SELF_ID,
      group_id: 123456789,
    });

    await handleNoticeEvent(pokeEvent, eventDeps);
    await waitMs(50);

    expect(captured).toHaveLength(1);
    expect(captured[0].action).toBe("group_poke");
    expect(captured[0].params).toEqual({
      group_id: 123456789,
      user_id: 987654321,
    });
  });

  // --- 9. Message with media segments ---

  it("extracts imageUrls and plainText from mixed media message", async () => {
    const onMessage = vi.fn();
    const config = parseConfig({
      allowGroups: ["123456789"],
      requireMention: false,
    });
    const deps: BotDeps = {
      selfId: SELF_ID,
      config,
      dedup,
      keywordMatcher: new KeywordMatcher([]),
      log: vi.fn(),
      onMessage,
    };

    client.onEvent((event) => handleOneBotEvent(event, deps));

    const segments: OneBotSegment[] = [
      { type: "text", data: { text: "check this " } },
      { type: "image", data: { file: "a.jpg", url: "https://img.example.com/a.jpg" } },
      { type: "text", data: { text: " and this " } },
      { type: "image", data: { file: "b.png", url: "https://img.example.com/b.png" } },
    ];

    const event = makeGroupMessage({ message: segments });
    server.broadcast(event);
    await waitMs(50);

    expect(onMessage).toHaveBeenCalledOnce();
    const ctx: NapcatMessageContext = onMessage.mock.calls[0][0];
    expect(ctx.plainText).toBe("check this  and this ");
    expect(ctx.imageUrls).toEqual([
      "https://img.example.com/a.jpg",
      "https://img.example.com/b.png",
    ]);
  });

  // --- 10. Throttle integration ---

  it("merges rapid messages and flushes once after debounce", async () => {
    const flushed: Array<{ chatId: string; merged: string }> = [];
    const throttle = new MessageThrottle({ debounceMs: 50, maxQueueSize: 10 });
    throttle.onFlush((chatId, merged) => flushed.push({ chatId, merged }));

    throttle.enqueue("group:123", { senderId: "1", senderName: "Alice", text: "msg1" });
    throttle.enqueue("group:123", { senderId: "2", senderName: "Bob", text: "msg2" });
    throttle.enqueue("group:123", { senderId: "1", senderName: "Alice", text: "msg3" });

    // Not flushed yet
    expect(flushed).toHaveLength(0);

    // Wait for debounce to fire
    await waitMs(100);

    expect(flushed).toHaveLength(1);
    expect(flushed[0].chatId).toBe("group:123");
    expect(flushed[0].merged).toBe(
      "[Alice] msg1\n[Bob] msg2\n[Alice] msg3"
    );

    throttle.destroy();
  });

  // --- Additional edge cases ---

  it("processes group message with @bot when requireMention is true", async () => {
    const onMessage = vi.fn();
    const config = parseConfig({
      allowGroups: ["123456789"],
      requireMention: true,
    });
    const deps: BotDeps = {
      selfId: SELF_ID,
      config,
      dedup,
      keywordMatcher: new KeywordMatcher([]),
      log: vi.fn(),
      onMessage,
    };

    client.onEvent((event) => handleOneBotEvent(event, deps));

    const event = makeGroupMessage({
      message: [
        { type: "at", data: { qq: String(SELF_ID) } },
        { type: "text", data: { text: " what time is it?" } },
      ],
    });

    server.broadcast(event);
    await waitMs(50);

    expect(onMessage).toHaveBeenCalledOnce();
    const ctx: NapcatMessageContext = onMessage.mock.calls[0][0];
    expect(ctx.atTargets).toContain(String(SELF_ID));
    expect(ctx.plainText).toBe(" what time is it?");
  });

  it("rejects group message without mention when requireMention is true and no keyword match", async () => {
    const onMessage = vi.fn();
    const config = parseConfig({
      allowGroups: ["123456789"],
      requireMention: true,
    });
    const deps: BotDeps = {
      selfId: SELF_ID,
      config,
      dedup,
      keywordMatcher: new KeywordMatcher([]),
      log: vi.fn(),
      onMessage,
    };

    client.onEvent((event) => handleOneBotEvent(event, deps));

    const event = makeGroupMessage({
      message: [{ type: "text", data: { text: "random chat" } }],
    });

    server.broadcast(event);
    await waitMs(50);

    expect(onMessage).not.toHaveBeenCalled();
  });

  it("ignores poke notice not targeting bot", async () => {
    const captured: OneBotApiRequest[] = [];

    server.respondToNext((req) => {
      const r = req as OneBotApiRequest;
      captured.push(r);
      return { status: "ok", retcode: 0, data: null, echo: r.echo };
    });

    const eventDeps: EventHandlerDeps = {
      selfId: SELF_ID,
      log: vi.fn(),
      client,
    };

    const pokeEvent = makePokeNotice({
      user_id: 987654321,
      target_id: 999999999, // not the bot
      group_id: 123456789,
    });

    await handleNoticeEvent(pokeEvent, eventDeps);
    await waitMs(50);

    // No API call should have been made
    expect(captured).toHaveLength(0);
  });

  it("throttle flushes immediately when maxQueueSize is reached", () => {
    const flushed: Array<{ chatId: string; merged: string }> = [];
    const throttle = new MessageThrottle({ debounceMs: 5000, maxQueueSize: 3 });
    throttle.onFlush((chatId, merged) => flushed.push({ chatId, merged }));

    throttle.enqueue("g:1", { senderId: "1", senderName: "A", text: "x" });
    throttle.enqueue("g:1", { senderId: "2", senderName: "B", text: "y" });

    expect(flushed).toHaveLength(0);

    // Third message hits maxQueueSize
    throttle.enqueue("g:1", { senderId: "3", senderName: "C", text: "z" });

    expect(flushed).toHaveLength(1);
    expect(flushed[0].merged).toBe("[A] x\n[B] y\n[C] z");

    throttle.destroy();
  });
});

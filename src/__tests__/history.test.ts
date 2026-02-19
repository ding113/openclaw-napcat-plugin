import { describe, it, expect, vi } from "vitest";
import type { OneBotClient } from "../onebot-client.js";
import type { OneBotSegment } from "../onebot-types.js";
import {
  fetchGroupHistory,
  formatHistoryContext,
  recordHistoryEntry,
  type ChatHistoryEntry,
} from "../history.js";

// ─── fetchGroupHistory ───

describe("fetchGroupHistory", () => {
  const makeClient = (impl: (...args: unknown[]) => unknown) =>
    ({ callApi: vi.fn(impl) }) as unknown as OneBotClient;

  const mkMsg = (
    id: number,
    userId: number,
    nickname: string,
    card: string | undefined,
    segments: OneBotSegment[],
    time: number,
  ) => ({
    message_id: id,
    user_id: userId,
    message: segments,
    sender: { nickname, card, user_id: userId },
    time,
  });

  it("returns formatted entries from API response", async () => {
    const client = makeClient(() =>
      Promise.resolve({
        messages: [
          mkMsg(1, 100, "Alice", "", [{ type: "text", data: { text: "hello" } }], 1000),
          mkMsg(2, 200, "Bob", "", [{ type: "text", data: { text: "world" } }], 2000),
        ],
      }),
    );

    const entries = await fetchGroupHistory(client, 999, 10);

    expect(entries).toEqual([
      { senderName: "Alice", senderId: "100", text: "hello", timestamp: 1000, messageId: 1 },
      { senderName: "Bob", senderId: "200", text: "world", timestamp: 2000, messageId: 2 },
    ]);
  });

  it("uses card over nickname when available", async () => {
    const client = makeClient(() =>
      Promise.resolve({
        messages: [
          mkMsg(1, 100, "Alice", "CardAlice", [{ type: "text", data: { text: "hi" } }], 1000),
        ],
      }),
    );

    const entries = await fetchGroupHistory(client, 999, 10);

    expect(entries[0].senderName).toBe("CardAlice");
  });

  it("returns empty array on API error", async () => {
    const client = makeClient(() => Promise.reject(new Error("network")));

    const entries = await fetchGroupHistory(client, 999, 10);

    expect(entries).toEqual([]);
  });

  it("sorts by timestamp ascending", async () => {
    const client = makeClient(() =>
      Promise.resolve({
        messages: [
          mkMsg(3, 300, "C", "", [{ type: "text", data: { text: "third" } }], 3000),
          mkMsg(1, 100, "A", "", [{ type: "text", data: { text: "first" } }], 1000),
          mkMsg(2, 200, "B", "", [{ type: "text", data: { text: "second" } }], 2000),
        ],
      }),
    );

    const entries = await fetchGroupHistory(client, 999, 10);

    expect(entries.map((e) => e.timestamp)).toEqual([1000, 2000, 3000]);
  });

  it("converts mixed segments to plain text", async () => {
    const client = makeClient(() =>
      Promise.resolve({
        messages: [
          mkMsg(
            1,
            100,
            "Alice",
            "",
            [
              { type: "text", data: { text: "look " } },
              { type: "image", data: { file: "a.jpg" } },
            ],
            1000,
          ),
        ],
      }),
    );

    const entries = await fetchGroupHistory(client, 999, 10);

    expect(entries[0].text).toBe("look [图片]");
  });
});

// ─── formatHistoryContext ───

describe("formatHistoryContext", () => {
  it("formats entries correctly", () => {
    const entries: ChatHistoryEntry[] = [
      { senderName: "Alice", senderId: "100", text: "hello", timestamp: 1000, messageId: 1 },
      { senderName: "Bob", senderId: "200", text: "world", timestamp: 2000, messageId: 2 },
    ];

    const result = formatHistoryContext(entries);

    expect(result).toBe("[Alice(100)] hello\n[Bob(200)] world");
  });

  it("empty array returns empty string", () => {
    expect(formatHistoryContext([])).toBe("");
  });
});

// ─── recordHistoryEntry ───

describe("recordHistoryEntry", () => {
  it("adds entry to map", () => {
    const map = new Map<string, ChatHistoryEntry[]>();
    const entry: ChatHistoryEntry = {
      senderName: "Alice",
      senderId: "100",
      text: "hi",
      timestamp: 1000,
      messageId: 1,
    };

    recordHistoryEntry(map, "group_999", entry, 50);

    expect(map.get("group_999")).toEqual([entry]);
  });

  it("creates new array for new chatId", () => {
    const map = new Map<string, ChatHistoryEntry[]>();
    const entry: ChatHistoryEntry = {
      senderName: "Bob",
      senderId: "200",
      text: "hey",
      timestamp: 2000,
      messageId: 2,
    };

    recordHistoryEntry(map, "group_111", entry, 50);

    expect(map.has("group_111")).toBe(true);
    expect(map.get("group_111")!.length).toBe(1);
  });

  it("trims oldest when exceeding maxSize", () => {
    const map = new Map<string, ChatHistoryEntry[]>();
    const chatId = "group_999";

    for (let i = 0; i < 3; i++) {
      recordHistoryEntry(
        map,
        chatId,
        {
          senderName: `User${i}`,
          senderId: String(i),
          text: `msg${i}`,
          timestamp: i * 1000,
          messageId: i,
        },
        2,
      );
    }

    const entries = map.get(chatId)!;
    expect(entries.length).toBe(2);
    expect(entries[0].text).toBe("msg1");
    expect(entries[1].text).toBe("msg2");
  });
});

import { describe, it, expect, vi } from "vitest";
import type { OneBotClient } from "../onebot-client.js";
import type { OneBotSegment, GetForwardMsgResult } from "../onebot-types.js";
import {
  parseForwardMessage,
  formatForwardMessages,
  type ForwardMessage,
} from "../forward.js";

function mockClient(
  responses: Record<string, GetForwardMsgResult>,
): OneBotClient {
  return {
    callApi: vi.fn(async (_action: string, params: Record<string, unknown>) => {
      const id = params.id as string;
      const result = responses[id];
      if (!result) throw new Error(`Unknown forward id: ${id}`);
      return result;
    }),
  } as unknown as OneBotClient;
}

function textSeg(text: string): OneBotSegment {
  return { type: "text", data: { text } };
}

function forwardSeg(id: string): OneBotSegment {
  return { type: "forward", data: { id } };
}

function imageSeg(): OneBotSegment {
  return { type: "image", data: { file: "pic.png" } };
}

describe("parseForwardMessage", () => {
  it("parses single-level forward with multiple messages", async () => {
    const client = mockClient({
      "fwd-1": {
        messages: [
          {
            content: [textSeg("hello")],
            sender: { user_id: 100, nickname: "Alice" },
            time: 1000,
          },
          {
            content: [textSeg("world"), imageSeg()],
            sender: { user_id: 200, nickname: "Bob" },
            time: 1001,
          },
        ],
      },
    });

    const result = await parseForwardMessage(client, "fwd-1");

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      sender: { userId: 100, nickname: "Alice" },
      content: "hello",
      rawSegments: [textSeg("hello")],
      depth: 0,
      time: 1000,
    });
    expect(result[1]).toEqual({
      sender: { userId: 200, nickname: "Bob" },
      content: "world[图片]",
      rawSegments: [textSeg("world"), imageSeg()],
      depth: 0,
      time: 1001,
    });
  });

  it("parses nested forward (forward within forward)", async () => {
    const client = mockClient({
      "fwd-outer": {
        messages: [
          {
            content: [textSeg("before nested")],
            sender: { user_id: 1, nickname: "A" },
            time: 100,
          },
          {
            content: [forwardSeg("fwd-inner")],
            sender: { user_id: 2, nickname: "B" },
            time: 200,
          },
        ],
      },
      "fwd-inner": {
        messages: [
          {
            content: [textSeg("nested msg")],
            sender: { user_id: 3, nickname: "C" },
            time: 300,
          },
        ],
      },
    });

    const result = await parseForwardMessage(client, "fwd-outer");

    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({
      content: "before nested",
      depth: 0,
    });
    // The forward container message itself
    expect(result[1]).toMatchObject({
      content: "[转发消息]",
      depth: 0,
      sender: { userId: 2, nickname: "B" },
    });
    // The recursed inner message
    expect(result[2]).toMatchObject({
      content: "nested msg",
      depth: 1,
      sender: { userId: 3, nickname: "C" },
    });
  });

  it("stops at maxDepth and adds marker", async () => {
    const client = mockClient({
      "fwd-l0": {
        messages: [
          {
            content: [forwardSeg("fwd-l1")],
            sender: { user_id: 1, nickname: "A" },
            time: 100,
          },
        ],
      },
      "fwd-l1": {
        messages: [
          {
            content: [forwardSeg("fwd-l2")],
            sender: { user_id: 2, nickname: "B" },
            time: 200,
          },
        ],
      },
      "fwd-l2": {
        messages: [
          {
            content: [textSeg("deep")],
            sender: { user_id: 3, nickname: "C" },
            time: 300,
          },
        ],
      },
    });

    const result = await parseForwardMessage(client, "fwd-l0", { maxDepth: 2 });

    // depth 0: forward container -> depth 1: forward container -> depth 2: should be stopped
    const lastMsg = result[result.length - 1];
    expect(lastMsg.content).toContain("[已达最大转发深度]");
  });

  it("stops at maxMessages and adds marker", async () => {
    const client = mockClient({
      "fwd-big": {
        messages: Array.from({ length: 10 }, (_, i) => ({
          content: [textSeg(`msg-${i}`)],
          sender: { user_id: i, nickname: `User${i}` },
          time: 1000 + i,
        })),
      },
    });

    const result = await parseForwardMessage(client, "fwd-big", {
      maxMessages: 5,
    });

    expect(result).toHaveLength(5);
    const lastMsg = result[result.length - 1];
    expect(lastMsg.content).toContain("[消息过多已截断]");
  });

  it("handles empty forward (no messages)", async () => {
    const client = mockClient({
      "fwd-empty": { messages: [] },
    });

    const result = await parseForwardMessage(client, "fwd-empty");
    expect(result).toEqual([]);
  });

  it("handles API error gracefully (return empty array)", async () => {
    const client = {
      callApi: vi.fn(async () => {
        throw new Error("network error");
      }),
    } as unknown as OneBotClient;

    const result = await parseForwardMessage(client, "fwd-broken");
    expect(result).toEqual([]);
  });
});

describe("formatForwardMessages", () => {
  it("formats correctly with indentation", () => {
    const messages: ForwardMessage[] = [
      {
        sender: { userId: 1, nickname: "Alice" },
        content: "hello",
        rawSegments: [textSeg("hello")],
        depth: 0,
        time: 1000,
      },
      {
        sender: { userId: 2, nickname: "Bob" },
        content: "[转发消息]",
        rawSegments: [forwardSeg("fwd")],
        depth: 0,
        time: 1001,
      },
      {
        sender: { userId: 3, nickname: "Charlie" },
        content: "nested",
        rawSegments: [textSeg("nested")],
        depth: 1,
        time: 1002,
      },
      {
        sender: { userId: 4, nickname: "Dave" },
        content: "deep",
        rawSegments: [textSeg("deep")],
        depth: 2,
        time: 1003,
      },
    ];

    const formatted = formatForwardMessages(messages);
    const lines = formatted.split("\n");

    expect(lines[0]).toBe("[Alice] hello");
    expect(lines[1]).toBe("[Bob] [转发消息]");
    expect(lines[2]).toBe("  [Charlie] nested");
    expect(lines[3]).toBe("    [Dave] deep");
  });

  it("returns empty string for empty array", () => {
    expect(formatForwardMessages([])).toBe("");
  });
});

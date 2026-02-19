import { describe, it, expect } from "vitest";
import type { OneBotSegment } from "../onebot-types.js";
import { parseSegments, buildSegments, segmentsToPlainText } from "../segments.js";

describe("parseSegments", () => {
  it("returns empty result for empty array", () => {
    const result = parseSegments([]);
    expect(result).toEqual({
      plainText: "",
      imageUrls: [],
      atTargets: [],
      replyToId: undefined,
      replyToSeq: undefined,
      forwardId: undefined,
      faceIds: [],
    });
  });

  it("extracts plain text from text segments", () => {
    const segments: OneBotSegment[] = [
      { type: "text", data: { text: "hello world" } },
    ];
    const result = parseSegments(segments);
    expect(result.plainText).toBe("hello world");
  });

  it("merges consecutive text segments", () => {
    const segments: OneBotSegment[] = [
      { type: "text", data: { text: "hello " } },
      { type: "text", data: { text: "world" } },
    ];
    const result = parseSegments(segments);
    expect(result.plainText).toBe("hello world");
  });

  it("extracts image URLs preferring data.url over data.file", () => {
    const segments: OneBotSegment[] = [
      { type: "image", data: { file: "file:///a.png", url: "https://img.example.com/a.png" } },
      { type: "image", data: { file: "https://img.example.com/b.png" } },
    ];
    const result = parseSegments(segments);
    expect(result.imageUrls).toEqual([
      "https://img.example.com/a.png",
      "https://img.example.com/b.png",
    ]);
  });

  it("extracts at targets", () => {
    const segments: OneBotSegment[] = [
      { type: "at", data: { qq: "123456" } },
      { type: "at", data: { qq: "789012" } },
    ];
    const result = parseSegments(segments);
    expect(result.atTargets).toEqual(["123456", "789012"]);
  });

  it("extracts reply message_id and seq", () => {
    const segments: OneBotSegment[] = [
      { type: "reply", data: { id: "42", seq: "7" } },
      { type: "text", data: { text: "replying" } },
    ];
    const result = parseSegments(segments);
    expect(result.replyToId).toBe(42);
    expect(result.replyToSeq).toBe(7);
    expect(result.plainText).toBe("replying");
  });

  it("handles reply without seq", () => {
    const segments: OneBotSegment[] = [
      { type: "reply", data: { id: "99" } },
    ];
    const result = parseSegments(segments);
    expect(result.replyToId).toBe(99);
    expect(result.replyToSeq).toBeUndefined();
  });

  it("extracts forward id", () => {
    const segments: OneBotSegment[] = [
      { type: "forward", data: { id: "fwd-abc-123" } },
    ];
    const result = parseSegments(segments);
    expect(result.forwardId).toBe("fwd-abc-123");
  });

  it("extracts face ids", () => {
    const segments: OneBotSegment[] = [
      { type: "face", data: { id: "178" } },
      { type: "face", data: { id: "5" } },
    ];
    const result = parseSegments(segments);
    expect(result.faceIds).toEqual([178, 5]);
  });

  it("handles mixed segment types", () => {
    const segments: OneBotSegment[] = [
      { type: "reply", data: { id: "10" } },
      { type: "at", data: { qq: "111" } },
      { type: "text", data: { text: "hey " } },
      { type: "text", data: { text: "there" } },
      { type: "image", data: { file: "https://img.example.com/x.png" } },
      { type: "face", data: { id: "3" } },
    ];
    const result = parseSegments(segments);
    expect(result.replyToId).toBe(10);
    expect(result.atTargets).toEqual(["111"]);
    expect(result.plainText).toBe("hey there");
    expect(result.imageUrls).toEqual(["https://img.example.com/x.png"]);
    expect(result.faceIds).toEqual([3]);
  });
});

describe("buildSegments", () => {
  it("builds text-only segments", () => {
    const result = buildSegments("hello");
    expect(result).toEqual([{ type: "text", data: { text: "hello" } }]);
  });

  it("prepends reply segment", () => {
    const result = buildSegments("hi", { replyTo: 42 });
    expect(result).toEqual([
      { type: "reply", data: { id: "42" } },
      { type: "text", data: { text: "hi" } },
    ]);
  });

  it("prepends at segments", () => {
    const result = buildSegments("yo", { at: ["111", "222"] });
    expect(result).toEqual([
      { type: "at", data: { qq: "111" } },
      { type: "at", data: { qq: "222" } },
      { type: "text", data: { text: "yo" } },
    ]);
  });

  it("appends image segments", () => {
    const result = buildSegments("look", { images: ["https://a.png", "https://b.png"] });
    expect(result).toEqual([
      { type: "text", data: { text: "look" } },
      { type: "image", data: { file: "https://a.png" } },
      { type: "image", data: { file: "https://b.png" } },
    ]);
  });

  it("combines all options in correct order", () => {
    const result = buildSegments("msg", {
      replyTo: 1,
      at: ["100"],
      images: ["https://pic.png"],
    });
    expect(result).toEqual([
      { type: "reply", data: { id: "1" } },
      { type: "at", data: { qq: "100" } },
      { type: "text", data: { text: "msg" } },
      { type: "image", data: { file: "https://pic.png" } },
    ]);
  });
});

describe("segmentsToPlainText", () => {
  it("converts text segment", () => {
    expect(segmentsToPlainText([{ type: "text", data: { text: "hi" } }])).toBe("hi");
  });

  it("converts face segment", () => {
    expect(segmentsToPlainText([{ type: "face", data: { id: "1" } }])).toBe("[表情]");
  });

  it("converts image segment", () => {
    expect(segmentsToPlainText([{ type: "image", data: { file: "a.png" } }])).toBe("[图片]");
  });

  it("converts at segment with qq", () => {
    expect(segmentsToPlainText([{ type: "at", data: { qq: "123" } }])).toBe("@123");
  });

  it("converts at segment with name", () => {
    expect(segmentsToPlainText([{ type: "at", data: { qq: "123", name: "Alice" } }])).toBe("@Alice");
  });

  it("converts reply segment", () => {
    expect(segmentsToPlainText([{ type: "reply", data: { id: "1" } }])).toBe("[回复]");
  });

  it("converts record segment", () => {
    expect(segmentsToPlainText([{ type: "record", data: { file: "a.amr" } }])).toBe("[语音]");
  });

  it("converts video segment", () => {
    expect(segmentsToPlainText([{ type: "video", data: { file: "a.mp4" } }])).toBe("[视频]");
  });

  it("converts forward segment", () => {
    expect(segmentsToPlainText([{ type: "forward", data: { id: "fwd" } }])).toBe("[转发消息]");
  });

  it("converts json segment", () => {
    expect(segmentsToPlainText([{ type: "json", data: { data: "{}" } }])).toBe("[JSON消息]");
  });

  it("converts mface segment without summary", () => {
    expect(segmentsToPlainText([
      { type: "mface", data: { emoji_id: "1", emoji_package_id: "1", key: "k" } },
    ])).toBe("[表情包]");
  });

  it("converts mface segment with summary", () => {
    expect(segmentsToPlainText([
      { type: "mface", data: { emoji_id: "1", emoji_package_id: "1", key: "k", summary: "doge" } },
    ])).toBe("doge");
  });

  it("converts poke segment", () => {
    expect(segmentsToPlainText([{ type: "poke", data: { type: "1", id: "1" } }])).toBe("[戳一戳]");
  });

  it("converts node segment", () => {
    expect(segmentsToPlainText([{ type: "node", data: { id: "1" } }])).toBe("[消息节点]");
  });

  it("concatenates mixed segments", () => {
    const segments: OneBotSegment[] = [
      { type: "reply", data: { id: "1" } },
      { type: "at", data: { qq: "123", name: "Bob" } },
      { type: "text", data: { text: " hello " } },
      { type: "face", data: { id: "5" } },
      { type: "image", data: { file: "pic.png" } },
    ];
    expect(segmentsToPlainText(segments)).toBe("[回复]@Bob hello [表情][图片]");
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { OneBotClient } from "../onebot-client.js";
import type { NapcatConfig, NapcatSendResult } from "../types.js";

// Mock dependencies
vi.mock("../send.js", () => ({
  sendGroupMsg: vi.fn(),
  sendPrivateMsg: vi.fn(),
}));

import { sendGroupMsg, sendPrivateMsg } from "../send.js";
import { createNapcatOutbound } from "../outbound.js";

const mockSendGroupMsg = vi.mocked(sendGroupMsg);
const mockSendPrivateMsg = vi.mocked(sendPrivateMsg);

function createMockClient() {
  return {
    callApi: vi.fn(),
    state: "connected" as const,
  } as unknown as OneBotClient;
}

function makeCfg(overrides: Partial<NapcatConfig> = {}): NapcatConfig {
  return {
    enabled: true,
    wsUrl: "ws://localhost:3001",
    allowGroups: [],
    allowUsers: [],
    adminUsers: [],
    requireMention: false,
    keywordTriggers: [],
    throttle: { debounceMs: 0, maxQueueSize: 100 },
    reconnect: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    maxForwardDepth: 3,
    historyLimit: 20,
    ...overrides,
  };
}

describe("outbound adapter", () => {
  let client: OneBotClient;
  let log: ReturnType<typeof vi.fn>;
  let outbound: ReturnType<typeof createNapcatOutbound>;
  const cfg = makeCfg();

  beforeEach(() => {
    vi.clearAllMocks();
    client = createMockClient();
    log = vi.fn();
    outbound = createNapcatOutbound({ client, log });
  });

  describe("static properties", () => {
    it("has correct deliveryMode", () => {
      expect(outbound.deliveryMode).toBe("direct");
    });

    it("has correct textChunkLimit", () => {
      expect(outbound.textChunkLimit).toBe(4000);
    });

    it("has correct chunkerMode", () => {
      expect(outbound.chunkerMode).toBe("markdown");
    });
  });

  describe("chunker", () => {
    it("handles empty string", () => {
      expect(outbound.chunker("", 100)).toEqual([""]);
    });

    it("handles text shorter than limit", () => {
      const text = "Hello world";
      expect(outbound.chunker(text, 100)).toEqual(["Hello world"]);
    });

    it("splits at paragraph boundaries (double newline)", () => {
      const text = "Paragraph one.\n\nParagraph two.\n\nParagraph three.";
      const chunks = outbound.chunker(text, 30);
      // Each paragraph fits within 30 chars
      expect(chunks.length).toBeGreaterThanOrEqual(2);
      // Reassembled content should match original
      const joined = chunks.join("\n\n");
      expect(joined).toBe(text);
    });

    it("splits long paragraphs at single newlines", () => {
      // A single paragraph with multiple lines, total > limit
      const text = "Line one here.\nLine two here.\nLine three here.";
      const chunks = outbound.chunker(text, 30);
      expect(chunks.length).toBeGreaterThanOrEqual(2);
      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(30);
      }
    });

    it("splits a single long line at limit boundary", () => {
      const text = "A".repeat(50);
      const chunks = outbound.chunker(text, 20);
      expect(chunks).toEqual(["A".repeat(20), "A".repeat(20), "A".repeat(10)]);
    });
  });

  describe("sendText", () => {
    it("to group calls sendGroupMsg with stripped markdown", async () => {
      mockSendGroupMsg.mockResolvedValue({ messageId: 100 });

      const result = await outbound.sendText({
        cfg,
        to: "group:12345",
        text: "**bold text**",
        accountId: "bot1",
      });

      expect(mockSendGroupMsg).toHaveBeenCalledOnce();
      const [passedClient, groupId, segments] = mockSendGroupMsg.mock.calls[0];
      expect(passedClient).toBe(client);
      expect(groupId).toBe(12345);
      // Text should be stripped of markdown
      expect(segments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: "text", data: { text: "bold text" } }),
        ]),
      );
      expect(result).toEqual({ messageId: 100 });
    });

    it("to user calls sendPrivateMsg", async () => {
      mockSendPrivateMsg.mockResolvedValue({ messageId: 200 });

      const result = await outbound.sendText({
        cfg,
        to: "user:67890",
        text: "hello",
        accountId: "bot1",
      });

      expect(mockSendPrivateMsg).toHaveBeenCalledOnce();
      const [passedClient, userId, segments] = mockSendPrivateMsg.mock.calls[0];
      expect(passedClient).toBe(client);
      expect(userId).toBe(67890);
      expect(segments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: "text", data: { text: "hello" } }),
        ]),
      );
      expect(result).toEqual({ messageId: 200 });
    });

    it("with replyTo includes reply segment", async () => {
      mockSendGroupMsg.mockResolvedValue({ messageId: 300 });

      await outbound.sendText({
        cfg,
        to: "group:11111",
        text: "reply text",
        accountId: "bot1",
        replyTo: 999,
      });

      expect(mockSendGroupMsg).toHaveBeenCalledOnce();
      const segments = mockSendGroupMsg.mock.calls[0][2];
      expect(segments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: "reply", data: { id: "999" } }),
        ]),
      );
    });

    it("invalid target returns null", async () => {
      const result = await outbound.sendText({
        cfg,
        to: "invalid",
        text: "hello",
        accountId: "bot1",
      });

      expect(result).toBeNull();
      expect(log).toHaveBeenCalled();
      expect(mockSendGroupMsg).not.toHaveBeenCalled();
      expect(mockSendPrivateMsg).not.toHaveBeenCalled();
    });

    it("send error returns null and logs", async () => {
      mockSendGroupMsg.mockRejectedValue(new Error("network error"));

      const result = await outbound.sendText({
        cfg,
        to: "group:12345",
        text: "hello",
        accountId: "bot1",
      });

      expect(result).toBeNull();
      expect(log).toHaveBeenCalled();
    });
  });

  describe("sendMedia", () => {
    it("sends text then image to group", async () => {
      mockSendGroupMsg
        .mockResolvedValueOnce({ messageId: 400 })
        .mockResolvedValueOnce({ messageId: 401 });

      const result = await outbound.sendMedia({
        cfg,
        to: "group:12345",
        text: "**caption**",
        mediaUrl: "https://example.com/image.png",
        accountId: "bot1",
      });

      expect(mockSendGroupMsg).toHaveBeenCalledTimes(2);

      // First call: text message (stripped markdown)
      const textSegments = mockSendGroupMsg.mock.calls[0][2];
      expect(textSegments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: "text", data: { text: "caption" } }),
        ]),
      );

      // Second call: image segment
      const imageSegments = mockSendGroupMsg.mock.calls[1][2];
      expect(imageSegments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "image",
            data: { file: "https://example.com/image.png" },
          }),
        ]),
      );

      expect(result).toEqual({ messageId: 401 });
    });

    it("sends image only when no text", async () => {
      mockSendPrivateMsg.mockResolvedValue({ messageId: 500 });

      const result = await outbound.sendMedia({
        cfg,
        to: "user:67890",
        mediaUrl: "https://example.com/photo.jpg",
        accountId: "bot1",
      });

      // Only one call for the image
      expect(mockSendPrivateMsg).toHaveBeenCalledOnce();
      const segments = mockSendPrivateMsg.mock.calls[0][2];
      expect(segments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: "image",
            data: { file: "https://example.com/photo.jpg" },
          }),
        ]),
      );
      expect(result).toEqual({ messageId: 500 });
    });

    it("send error returns null", async () => {
      mockSendGroupMsg.mockRejectedValue(new Error("send failed"));

      const result = await outbound.sendMedia({
        cfg,
        to: "group:12345",
        mediaUrl: "https://example.com/image.png",
        accountId: "bot1",
      });

      expect(result).toBeNull();
      expect(log).toHaveBeenCalled();
    });

    it("invalid target returns null", async () => {
      const result = await outbound.sendMedia({
        cfg,
        to: "bad-target",
        mediaUrl: "https://example.com/image.png",
        accountId: "bot1",
      });

      expect(result).toBeNull();
      expect(log).toHaveBeenCalled();
    });
  });
});

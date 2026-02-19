import { describe, it, expect, vi, beforeEach } from "vitest";
import { createReplyDispatcher } from "../reply-dispatcher.js";
import type { OneBotSegment } from "../onebot-types.js";

// Mock dependencies
vi.mock("../markdown.js", () => ({
  stripMarkdown: vi.fn((t: string) => t.replace(/\*\*/g, "")),
}));

vi.mock("../segments.js", () => ({
  buildSegments: vi.fn((text: string, opts?: { replyTo?: number; at?: string[] }) => {
    const segs: OneBotSegment[] = [];
    if (opts?.replyTo != null) segs.push({ type: "reply", data: { id: String(opts.replyTo) } });
    if (opts?.at) {
      for (const qq of opts.at) segs.push({ type: "at", data: { qq } });
    }
    segs.push({ type: "text", data: { text } });
    return segs;
  }),
}));

vi.mock("../send.js", () => ({
  sendGroupMsg: vi.fn(async () => ({ messageId: 1 })),
  sendPrivateMsg: vi.fn(async () => ({ messageId: 2 })),
}));

vi.mock("../targets.js", () => ({
  extractTargetFromTo: vi.fn((to: string) => {
    if (to.startsWith("group:")) return { type: "group", id: to.slice(6) };
    if (to.startsWith("user:")) return { type: "user", id: to.slice(5) };
    return null;
  }),
}));

import { stripMarkdown } from "../markdown.js";
import { buildSegments } from "../segments.js";
import { sendGroupMsg, sendPrivateMsg } from "../send.js";
import { extractTargetFromTo } from "../targets.js";

function createMockDeps() {
  return {
    client: { callApi: vi.fn() },
    log: vi.fn(),
  };
}

describe("createReplyDispatcher", () => {
  let deps: ReturnType<typeof createMockDeps>;

  beforeEach(() => {
    vi.clearAllMocks();
    deps = createMockDeps();
  });

  describe("dispatch", () => {
    it("sends to group with stripped markdown", async () => {
      const dispatcher = createReplyDispatcher(deps);

      await dispatcher.dispatch({ to: "group:123456", text: "**hello**" });

      expect(stripMarkdown).toHaveBeenCalledWith("**hello**");
      expect(extractTargetFromTo).toHaveBeenCalledWith("group:123456");
      expect(buildSegments).toHaveBeenCalledWith("hello", {});
      expect(sendGroupMsg).toHaveBeenCalledWith(
        deps.client,
        123456,
        expect.any(Array),
      );
    });

    it("sends to user", async () => {
      const dispatcher = createReplyDispatcher(deps);

      await dispatcher.dispatch({ to: "user:789", text: "hi" });

      expect(sendPrivateMsg).toHaveBeenCalledWith(
        deps.client,
        789,
        expect.any(Array),
      );
    });

    it("with replyTo includes reply segment", async () => {
      const dispatcher = createReplyDispatcher(deps);

      await dispatcher.dispatch({ to: "group:100", text: "reply", replyTo: 42 });

      expect(buildSegments).toHaveBeenCalledWith("reply", { replyTo: 42 });
    });

    it("with at includes at segments", async () => {
      const dispatcher = createReplyDispatcher(deps);

      await dispatcher.dispatch({ to: "group:100", text: "hey", at: ["111", "222"] });

      expect(buildSegments).toHaveBeenCalledWith("hey", { at: ["111", "222"] });
    });

    it("invalid target logs error and returns", async () => {
      const dispatcher = createReplyDispatcher(deps);

      await dispatcher.dispatch({ to: "invalid", text: "nope" });

      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("invalid target"),
      );
      expect(sendGroupMsg).not.toHaveBeenCalled();
      expect(sendPrivateMsg).not.toHaveBeenCalled();
    });

    it("send error logs error", async () => {
      vi.mocked(sendGroupMsg).mockRejectedValueOnce(new Error("network"));
      const dispatcher = createReplyDispatcher(deps);

      await dispatcher.dispatch({ to: "group:100", text: "fail" });

      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("send failed"),
        expect.any(Error),
      );
    });
  });

  describe("dispatchChunked", () => {
    it("short text sends as single message", async () => {
      const dispatcher = createReplyDispatcher(deps);

      await dispatcher.dispatchChunked({ to: "group:100", text: "short", replyTo: 1 }, 100);

      expect(sendGroupMsg).toHaveBeenCalledTimes(1);
      expect(buildSegments).toHaveBeenCalledWith("short", { replyTo: 1 });
    });

    it("long text splits into chunks at newlines", async () => {
      const dispatcher = createReplyDispatcher(deps);
      const text = "line1\nline2\nline3\nline4";
      // chunkLimit=12 => "line1\nline2\n" fits (12), then "line3\nline4" (11)

      await dispatcher.dispatchChunked({ to: "group:100", text, replyTo: 5 }, 12);

      expect(sendGroupMsg).toHaveBeenCalledTimes(2);
    });

    it("first chunk has replyTo, subsequent chunks do not", async () => {
      const dispatcher = createReplyDispatcher(deps);
      const text = "aaa\nbbb\nccc";

      await dispatcher.dispatchChunked({ to: "group:100", text, replyTo: 7, at: ["99"] }, 6);

      const calls = vi.mocked(buildSegments).mock.calls;
      // First chunk should have replyTo and at
      const firstOpts = calls[0][1];
      expect(firstOpts).toEqual(expect.objectContaining({ replyTo: 7, at: ["99"] }));

      // Subsequent chunks should not have replyTo or at
      for (let i = 1; i < calls.length; i++) {
        const opts = calls[i][1];
        expect(opts).toEqual({});
      }
    });
  });
});

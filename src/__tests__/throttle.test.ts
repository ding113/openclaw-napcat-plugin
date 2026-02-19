import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MessageThrottle } from "../throttle.js";

describe("MessageThrottle", () => {
  let throttle: MessageThrottle;
  let flushSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    flushSpy = vi.fn();
    throttle = new MessageThrottle({ debounceMs: 500, maxQueueSize: 3 });
    throttle.onFlush(flushSpy);
  });

  afterEach(() => {
    throttle.destroy();
    vi.useRealTimers();
  });

  it("enqueue adds message to queue", () => {
    throttle.enqueue("chat1", { senderId: "u1", senderName: "Alice", text: "hello" });
    expect(throttle.getQueueSize("chat1")).toBe(1);
  });

  it("getQueueSize returns 0 for unknown chatId", () => {
    expect(throttle.getQueueSize("unknown")).toBe(0);
  });

  it("debounce: flush fires after debounceMs of silence", () => {
    throttle.enqueue("chat1", { senderId: "u1", senderName: "Alice", text: "hello" });
    expect(flushSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(500);
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(flushSpy).toHaveBeenCalledWith("chat1", "[Alice] hello");
  });

  it("debounce: messages within window are merged into single flush", () => {
    throttle.enqueue("chat1", { senderId: "u1", senderName: "Alice", text: "hello" });
    vi.advanceTimersByTime(200);
    throttle.enqueue("chat1", { senderId: "u2", senderName: "Bob", text: "world" });
    vi.advanceTimersByTime(500);

    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(flushSpy).toHaveBeenCalledWith("chat1", "[Alice] hello\n[Bob] world");
  });

  it("rapid messages reset the debounce timer", () => {
    throttle.enqueue("chat1", { senderId: "u1", senderName: "Alice", text: "a" });
    vi.advanceTimersByTime(400);
    // Still within debounce window, add another message — timer resets
    throttle.enqueue("chat1", { senderId: "u1", senderName: "Alice", text: "b" });
    vi.advanceTimersByTime(400);
    // 400ms after second enqueue — not yet 500ms, should not have flushed
    expect(flushSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    // Now 500ms after last enqueue
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(flushSpy).toHaveBeenCalledWith("chat1", "[Alice] a\n[Alice] b");
  });

  it("maxQueueSize: queue full triggers immediate flush", () => {
    throttle.enqueue("chat1", { senderId: "u1", senderName: "Alice", text: "1" });
    throttle.enqueue("chat1", { senderId: "u2", senderName: "Bob", text: "2" });
    expect(flushSpy).not.toHaveBeenCalled();

    throttle.enqueue("chat1", { senderId: "u3", senderName: "Carol", text: "3" });
    // maxQueueSize is 3, should flush immediately
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(flushSpy).toHaveBeenCalledWith(
      "chat1",
      "[Alice] 1\n[Bob] 2\n[Carol] 3",
    );
    expect(throttle.getQueueSize("chat1")).toBe(0);
  });

  it("maxQueueSize flush cancels pending debounce timer", () => {
    throttle.enqueue("chat1", { senderId: "u1", senderName: "A", text: "1" });
    throttle.enqueue("chat1", { senderId: "u2", senderName: "B", text: "2" });
    throttle.enqueue("chat1", { senderId: "u3", senderName: "C", text: "3" });
    // Flushed by maxQueueSize
    expect(flushSpy).toHaveBeenCalledTimes(1);

    // Advance past debounceMs — should NOT fire again
    vi.advanceTimersByTime(1000);
    expect(flushSpy).toHaveBeenCalledTimes(1);
  });

  it("separate chatIds have independent queues and timers", () => {
    throttle.enqueue("chat1", { senderId: "u1", senderName: "Alice", text: "hi" });
    throttle.enqueue("chat2", { senderId: "u2", senderName: "Bob", text: "yo" });

    expect(throttle.getQueueSize("chat1")).toBe(1);
    expect(throttle.getQueueSize("chat2")).toBe(1);

    vi.advanceTimersByTime(500);
    expect(flushSpy).toHaveBeenCalledTimes(2);
    expect(flushSpy).toHaveBeenCalledWith("chat1", "[Alice] hi");
    expect(flushSpy).toHaveBeenCalledWith("chat2", "[Bob] yo");
  });

  it("flush merges messages with sender names", () => {
    throttle.enqueue("chat1", { senderId: "u1", senderName: "Alice", text: "line1" });
    throttle.enqueue("chat1", { senderId: "u2", senderName: "Bob", text: "line2" });
    throttle.flush("chat1");

    expect(flushSpy).toHaveBeenCalledWith("chat1", "[Alice] line1\n[Bob] line2");
    expect(throttle.getQueueSize("chat1")).toBe(0);
  });

  it("flush on empty queue does not call callback", () => {
    throttle.flush("chat1");
    expect(flushSpy).not.toHaveBeenCalled();
  });

  it("onFlush callback receives chatId and merged text", () => {
    throttle.enqueue("room42", { senderId: "u1", senderName: "Zed", text: "ping" });
    vi.advanceTimersByTime(500);

    expect(flushSpy).toHaveBeenCalledTimes(1);
    const [chatId, merged] = flushSpy.mock.calls[0];
    expect(chatId).toBe("room42");
    expect(merged).toBe("[Zed] ping");
  });

  it("destroy clears all timers and queues", () => {
    throttle.enqueue("chat1", { senderId: "u1", senderName: "Alice", text: "hi" });
    throttle.enqueue("chat2", { senderId: "u2", senderName: "Bob", text: "yo" });
    throttle.destroy();

    expect(throttle.getQueueSize("chat1")).toBe(0);
    expect(throttle.getQueueSize("chat2")).toBe(0);

    // Timers should be cleared — no flush after advancing
    vi.advanceTimersByTime(1000);
    expect(flushSpy).not.toHaveBeenCalled();
  });
});

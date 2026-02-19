import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MessageDedup } from "../dedup.js";

describe("MessageDedup", () => {
  let dedup: MessageDedup;

  beforeEach(() => {
    vi.useFakeTimers();
    dedup = new MessageDedup();
  });

  afterEach(() => {
    dedup.destroy();
    vi.useRealTimers();
  });

  it("first call with messageId returns false", () => {
    expect(dedup.isDuplicate(1001)).toBe(false);
  });

  it("second call with same messageId returns true", () => {
    dedup.isDuplicate(1001);
    expect(dedup.isDuplicate(1001)).toBe(true);
  });

  it("different messageId returns false", () => {
    dedup.isDuplicate(1001);
    expect(dedup.isDuplicate(2002)).toBe(false);
  });

  it("after TTL expires, same messageId returns false again", () => {
    dedup.isDuplicate(1001);
    vi.advanceTimersByTime(60_001);
    expect(dedup.isDuplicate(1001)).toBe(false);
  });

  it("cleanup removes expired entries", () => {
    dedup.isDuplicate(1001);
    vi.advanceTimersByTime(60_001);
    dedup.cleanup();
    // After cleanup + TTL, re-inserting should return false
    expect(dedup.isDuplicate(1001)).toBe(false);
  });

  it("cleanup keeps non-expired entries", () => {
    dedup.isDuplicate(1001);
    vi.advanceTimersByTime(30_000);
    dedup.cleanup();
    expect(dedup.isDuplicate(1001)).toBe(true);
  });

  it("destroy clears interval and map", () => {
    dedup.isDuplicate(1001);
    dedup.destroy();
    // After destroy, the map is cleared so messageId is fresh
    expect(dedup.isDuplicate(1001)).toBe(false);
  });

  it("auto cleanup runs on 30s interval", () => {
    const spy = vi.spyOn(dedup, "cleanup");
    vi.advanceTimersByTime(30_000);
    expect(spy).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30_000);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

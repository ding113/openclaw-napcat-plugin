import { describe, it, expect, vi } from "vitest";
import { KeywordMatcher } from "../keyword.js";

describe("KeywordMatcher", () => {
  it("matches simple keyword (case insensitive by default)", () => {
    const m = new KeywordMatcher([{ pattern: "hello" }]);
    expect(m.matches("Hello World")).toBe(true);
    expect(m.matches("HELLO")).toBe(true);
    expect(m.matches("say hello please")).toBe(true);
  });

  it("matches regex pattern with special chars", () => {
    const m = new KeywordMatcher([{ pattern: "\\bfoo\\b" }]);
    expect(m.matches("foo")).toBe(true);
    expect(m.matches("foobar")).toBe(false);
    expect(m.matches("a foo b")).toBe(true);
  });

  it("matches with custom flags", () => {
    const m = new KeywordMatcher([{ pattern: "^hello$", flags: "" }]);
    expect(m.matches("hello")).toBe(true);
    expect(m.matches("Hello")).toBe(false);
    expect(m.matches("hello world")).toBe(false);
  });

  it("no match returns false", () => {
    const m = new KeywordMatcher([{ pattern: "xyz" }]);
    expect(m.matches("abc")).toBe(false);
  });

  it("getMatchedPattern returns first matching pattern string", () => {
    const m = new KeywordMatcher([
      { pattern: "alpha" },
      { pattern: "beta" },
    ]);
    expect(m.getMatchedPattern("this is beta stuff")).toBe("beta");
    expect(m.getMatchedPattern("alpha and beta")).toBe("alpha");
  });

  it("getMatchedPattern returns null when no match", () => {
    const m = new KeywordMatcher([{ pattern: "nope" }]);
    expect(m.getMatchedPattern("nothing here")).toBeNull();
  });

  it("invalid regex is skipped with warning log", () => {
    const log = vi.fn();
    const m = new KeywordMatcher(
      [{ pattern: "[invalid" }, { pattern: "good" }],
      log,
    );
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0][0]).toMatch(/skip/i);
    expect(m.patternCount).toBe(1);
    expect(m.matches("good")).toBe(true);
  });

  it("patternCount reflects valid patterns only", () => {
    const m = new KeywordMatcher([
      { pattern: "a" },
      { pattern: "b" },
      { pattern: "c" },
    ]);
    expect(m.patternCount).toBe(3);
  });

  it("empty patterns array: matches returns false", () => {
    const m = new KeywordMatcher([]);
    expect(m.matches("anything")).toBe(false);
    expect(m.getMatchedPattern("anything")).toBeNull();
    expect(m.patternCount).toBe(0);
  });

  it("multiple patterns: first match wins", () => {
    const m = new KeywordMatcher([
      { pattern: "first" },
      { pattern: "second" },
      { pattern: "first" },
    ]);
    // getMatchedPattern should return the source of the first matching entry
    expect(m.getMatchedPattern("first and second")).toBe("first");
  });
});

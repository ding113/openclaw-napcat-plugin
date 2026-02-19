import { describe, it, expect } from "vitest";
import { NapcatConfigSchema } from "../config-schema.js";
import { resolveNapcatAccount, listNapcatAccountIds, isNapcatEnabled, isNapcatConfigured } from "../accounts.js";

describe("NapcatConfigSchema", () => {
  it("parses empty object with defaults", () => {
    const result = NapcatConfigSchema.parse({});
    expect(result.enabled).toBe(true);
    expect(result.wsUrl).toBe("ws://127.0.0.1:3001");
    expect(result.requireMention).toBe(true);
    expect(result.allowGroups).toEqual([]);
    expect(result.throttle.debounceMs).toBe(3000);
    expect(result.reconnect.maxRetries).toBe(-1);
    expect(result.maxForwardDepth).toBe(10);
    expect(result.historyLimit).toBe(20);
  });

  it("accepts valid config", () => {
    const result = NapcatConfigSchema.parse({
      wsUrl: "ws://192.168.1.1:3001",
      token: "secret",
      allowGroups: ["123456"],
      requireMention: false,
    });
    expect(result.wsUrl).toBe("ws://192.168.1.1:3001");
    expect(result.token).toBe("secret");
    expect(result.allowGroups).toEqual(["123456"]);
    expect(result.requireMention).toBe(false);
  });

  it("rejects invalid wsUrl", () => {
    expect(() => NapcatConfigSchema.parse({ wsUrl: "not-a-url" })).toThrow();
  });

  it("rejects negative debounceMs", () => {
    expect(() =>
      NapcatConfigSchema.parse({ throttle: { debounceMs: -1 } })
    ).toThrow();
  });

  it("validates keywordTriggers", () => {
    const result = NapcatConfigSchema.parse({
      keywordTriggers: [{ pattern: "hello", flags: "i" }],
    });
    expect(result.keywordTriggers).toHaveLength(1);
    expect(result.keywordTriggers[0].pattern).toBe("hello");
  });

  it("rejects empty keyword pattern", () => {
    expect(() =>
      NapcatConfigSchema.parse({ keywordTriggers: [{ pattern: "" }] })
    ).toThrow();
  });
});

describe("resolveNapcatAccount", () => {
  it("returns default account with defaults", () => {
    const account = resolveNapcatAccount({});
    expect(account.accountId).toBe("default");
    expect(account.enabled).toBe(true);
    expect(account.configured).toBe(true);
    expect(account.config.wsUrl).toBe("ws://127.0.0.1:3001");
  });

  it("handles null/undefined config", () => {
    const account = resolveNapcatAccount(null);
    expect(account.accountId).toBe("default");
    expect(account.enabled).toBe(true);
  });

  it("includes selfId when configured", () => {
    const account = resolveNapcatAccount({ selfId: "12345" });
    expect(account.selfId).toBe("12345");
  });
});

describe("listNapcatAccountIds", () => {
  it("returns single default account", () => {
    expect(listNapcatAccountIds({})).toEqual(["default"]);
  });
});

describe("isNapcatEnabled / isNapcatConfigured", () => {
  it("enabled returns config.enabled", () => {
    const cfg = NapcatConfigSchema.parse({ enabled: false });
    expect(isNapcatEnabled(cfg)).toBe(false);
  });

  it("configured returns true when wsUrl present", () => {
    const cfg = NapcatConfigSchema.parse({});
    expect(isNapcatConfigured(cfg)).toBe(true);
  });
});

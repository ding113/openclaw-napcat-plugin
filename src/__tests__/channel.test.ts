import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ResolvedNapcatAccount, NapcatMessageContext } from "../types.js";
import { NapcatConfigSchema } from "../config-schema.js";

// --- Mocks ---

const mockStartMonitor = vi.fn();
const mockStopMonitor = vi.fn();

vi.mock("../monitor.js", () => ({
  startMonitor: (...args: unknown[]) => mockStartMonitor(...args),
  stopMonitor: (...args: unknown[]) => mockStopMonitor(...args),
}));

const mockSendText = vi.fn();
const mockSendMedia = vi.fn();

vi.mock("../outbound.js", () => ({
  createNapcatOutbound: vi.fn(() => ({
    sendText: mockSendText,
    sendMedia: mockSendMedia,
  })),
}));

import { createNapcatOutbound } from "../outbound.js";
import { createNapcatChannel } from "../channel.js";

// --- Helpers ---

function makeAccount(overrides: Partial<ResolvedNapcatAccount> = {}): ResolvedNapcatAccount {
  return {
    accountId: "default",
    enabled: true,
    configured: true,
    config: NapcatConfigSchema.parse({ wsUrl: "ws://localhost:3001" }),
    selfId: "12345",
    ...overrides,
  };
}

function makeFakeMonitorHandle() {
  return {
    client: { callApi: vi.fn(), state: "connected" },
    dedup: { isDuplicate: vi.fn(), destroy: vi.fn() },
    throttle: { destroy: vi.fn() },
    memberCache: { clear: vi.fn() },
    stop: vi.fn(),
  };
}

// --- Tests ---

describe("createNapcatChannel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns object with id 'napcat'", () => {
    const ch = createNapcatChannel();
    expect(ch.id).toBe("napcat");
  });

  // --- meta ---

  describe("meta", () => {
    it("has required fields", () => {
      const ch = createNapcatChannel();
      expect(ch.meta.id).toBe("napcat");
      expect(ch.meta.label).toBe("NapCat QQ");
      expect(ch.meta.selectionLabel).toBe("QQ (NapCat)");
      expect(ch.meta.blurb).toContain("QQ");
      expect(ch.meta.aliases).toEqual(expect.arrayContaining(["qq", "napcat"]));
      expect(ch.meta.order).toBe(100);
    });
  });

  // --- capabilities ---

  describe("capabilities", () => {
    it("reflects QQ features", () => {
      const ch = createNapcatChannel();
      expect(ch.capabilities.chatTypes).toEqual(["direct", "channel"]);
      expect(ch.capabilities.media).toBe(true);
      expect(ch.capabilities.edit).toBe(false);
      expect(ch.capabilities.reply).toBe(true);
      expect(ch.capabilities.polls).toBe(false);
      expect(ch.capabilities.threads).toBe(false);
      expect(ch.capabilities.reactions).toBe(false);
    });
  });

  // --- config ---

  describe("config", () => {
    it("listAccountIds returns ['default']", () => {
      const ch = createNapcatChannel();
      expect(ch.config.listAccountIds({})).toEqual(["default"]);
    });

    it("resolveAccount returns valid account", () => {
      const ch = createNapcatChannel();
      const account = ch.config.resolveAccount({ wsUrl: "ws://localhost:3001" });
      expect(account.accountId).toBe("default");
      expect(account.enabled).toBe(true);
      expect(account.configured).toBe(true);
    });

    it("isEnabled returns account.enabled", () => {
      const ch = createNapcatChannel();
      expect(ch.config.isEnabled(makeAccount({ enabled: true }))).toBe(true);
      expect(ch.config.isEnabled(makeAccount({ enabled: false }))).toBe(false);
    });

    it("isConfigured returns account.configured", () => {
      const ch = createNapcatChannel();
      expect(ch.config.isConfigured(makeAccount({ configured: true }))).toBe(true);
      expect(ch.config.isConfigured(makeAccount({ configured: false }))).toBe(false);
    });

    it("describeAccount returns snapshot with accountId and name", () => {
      const ch = createNapcatChannel();
      const desc = ch.config.describeAccount(makeAccount());
      expect(desc).toBeTruthy();
      expect(desc.accountId).toBe("default");
      expect(typeof desc.name).toBe("string");
    });
  });

  // --- configSchema ---

  describe("configSchema", () => {
    it("schema is NapcatConfigSchema", () => {
      const ch = createNapcatChannel();
      expect(ch.configSchema.schema).toBe(NapcatConfigSchema);
    });
  });

  // --- gateway ---

  describe("gateway", () => {
    it("startAccount calls startMonitor", async () => {
      const ch = createNapcatChannel();
      const fakeHandle = makeFakeMonitorHandle();
      mockStartMonitor.mockResolvedValue(fakeHandle);

      const account = makeAccount();
      const abortSignal = new AbortController().signal;
      const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

      const handle = await ch.gateway.startAccount({ account, abortSignal, log });

      expect(mockStartMonitor).toHaveBeenCalledOnce();
      expect(handle).toBe(fakeHandle);
    });

    it("stopAccount calls stopMonitor", async () => {
      const ch = createNapcatChannel();
      const fakeHandle = makeFakeMonitorHandle();
      mockStartMonitor.mockResolvedValue(fakeHandle);
      mockStopMonitor.mockResolvedValue(undefined);

      // Start first so monitorHandle is set
      const account = makeAccount();
      const abortSignal = new AbortController().signal;
      const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
      await ch.gateway.startAccount({ account, abortSignal, log });

      await ch.gateway.stopAccount({ account });

      expect(mockStopMonitor).toHaveBeenCalledOnce();
      expect(mockStopMonitor).toHaveBeenCalledWith(fakeHandle);
    });
  });

  // --- outbound ---

  describe("outbound", () => {
    describe("chunker", () => {
      it("returns empty array for empty string", () => {
        const ch = createNapcatChannel();
        expect(ch.outbound.chunker("", 100)).toEqual([]);
      });

      it("returns single chunk for short text", () => {
        const ch = createNapcatChannel();
        expect(ch.outbound.chunker("hello", 100)).toEqual(["hello"]);
      });

      it("splits long text at double newlines", () => {
        const ch = createNapcatChannel();
        const text = "AAA\n\nBBB\n\nCCC";
        const chunks = ch.outbound.chunker(text, 5);
        expect(chunks.length).toBeGreaterThan(1);
        expect(chunks.join("")).toContain("AAA");
        expect(chunks.join("")).toContain("BBB");
        expect(chunks.join("")).toContain("CCC");
      });

      it("splits at single newlines when no double newline fits", () => {
        const ch = createNapcatChannel();
        const text = "AAAA\nBBBB\nCCCC";
        const chunks = ch.outbound.chunker(text, 6);
        expect(chunks.length).toBeGreaterThan(1);
      });

      it("hard splits when no newline available", () => {
        const ch = createNapcatChannel();
        const text = "A".repeat(20);
        const chunks = ch.outbound.chunker(text, 5);
        expect(chunks.length).toBe(4);
        expect(chunks.every((c) => c.length <= 5)).toBe(true);
      });
    });

    it("sendText returns null when no monitor handle", async () => {
      const ch = createNapcatChannel();
      const result = await ch.outbound.sendText({ to: "group:123", text: "hi", log: vi.fn() });
      expect(result).toEqual({ channel: "napcat", messageId: "" });
    });

    it("sendText delegates to outbound after startAccount", async () => {
      const ch = createNapcatChannel();
      const fakeHandle = makeFakeMonitorHandle();
      mockStartMonitor.mockResolvedValue(fakeHandle);
      mockSendText.mockResolvedValue({ messageId: 42 });

      await ch.gateway.startAccount({
        account: makeAccount(),
        abortSignal: new AbortController().signal,
        log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      });

      const log = vi.fn();
      const result = await ch.outbound.sendText({ to: "group:123", text: "hi", log });

      expect(createNapcatOutbound).toHaveBeenCalledWith({
        client: fakeHandle.client,
        log,
      });
      expect(mockSendText).toHaveBeenCalledWith({ to: "group:123", text: "hi", log });
      expect(result).toEqual({ channel: "napcat", messageId: "42" });
    });

    it("sendMedia returns null when no monitor handle", async () => {
      const ch = createNapcatChannel();
      const result = await ch.outbound.sendMedia({ to: "group:123", mediaUrl: "http://x.png", log: vi.fn() });
      expect(result).toEqual({ channel: "napcat", messageId: "" });
    });

    it("sendMedia delegates to outbound after startAccount", async () => {
      const ch = createNapcatChannel();
      const fakeHandle = makeFakeMonitorHandle();
      mockStartMonitor.mockResolvedValue(fakeHandle);
      mockSendMedia.mockResolvedValue({ messageId: 99 });

      await ch.gateway.startAccount({
        account: makeAccount(),
        abortSignal: new AbortController().signal,
        log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      });

      const log = vi.fn();
      const result = await ch.outbound.sendMedia({ to: "group:123", mediaUrl: "http://x.png", log });

      expect(createNapcatOutbound).toHaveBeenCalledWith({
        client: fakeHandle.client,
        log,
      });
      expect(mockSendMedia).toHaveBeenCalledWith({ to: "group:123", mediaUrl: "http://x.png", log });
      expect(result).toEqual({ channel: "napcat", messageId: "99" });
    });
  });

  // --- agentPrompt ---

  describe("agentPrompt", () => {
    it("systemPrompt returns non-empty string", () => {
      const ch = createNapcatChannel();
      expect(ch.agentPrompt.systemPrompt()).toBeTruthy();
      expect(typeof ch.agentPrompt.systemPrompt()).toBe("string");
    });

    it("messageToolHints returns non-empty string array", () => {
      const ch = createNapcatChannel();
      const hints = ch.agentPrompt.messageToolHints();
      expect(Array.isArray(hints)).toBe(true);
      expect(hints.length).toBeGreaterThan(0);
    });
  });

  // --- groups ---

  describe("groups", () => {
    it("resolveToolPolicy returns undefined", () => {
      const ch = createNapcatChannel();
      expect(ch.groups.resolveToolPolicy({})).toBeUndefined();
    });
  });

  // --- status ---

  describe("status", () => {
    it("returns error for unconfigured account", () => {
      const ch = createNapcatChannel();
      const issues = ch.status.collectStatusIssues([{ accountId: "default", configured: false, enabled: true }]);
      expect(issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "config", message: expect.stringContaining("not configured") }),
        ]),
      );
    });

    it("returns warning for disabled account", () => {
      const ch = createNapcatChannel();
      const issues = ch.status.collectStatusIssues([{ accountId: "default", configured: true, enabled: false }]);
      expect(issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "config", message: expect.stringContaining("disabled") }),
        ]),
      );
    });

    it("returns empty for healthy account", () => {
      const ch = createNapcatChannel();
      const issues = ch.status.collectStatusIssues([{ accountId: "default", configured: true, enabled: true }]);
      expect(issues).toEqual([]);
    });
  });

  // --- defaults / reload / pairing / security ---

  describe("static config fields", () => {
    it("defaults.queue.debounceMs is 3000", () => {
      const ch = createNapcatChannel();
      expect(ch.defaults.queue.debounceMs).toBe(3000);
    });

    it("reload.configPrefixes includes napcat", () => {
      const ch = createNapcatChannel();
      expect(ch.reload.configPrefixes).toEqual(["channels.napcat"]);
    });

    it("pairing.idLabel is qqUserId", () => {
      const ch = createNapcatChannel();
      expect(ch.pairing.idLabel).toBe("qqUserId");
    });

    it("security.resolveDmPolicy returns allowlist policy", () => {
      const ch = createNapcatChannel();
      const result = ch.security.resolveDmPolicy();
      expect(result.policy).toBe("allowlist");
    });
  });
});

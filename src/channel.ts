import type { ResolvedNapcatAccount } from "./types.js";
import type { MonitorHandle } from "./monitor.js";
import { listNapcatAccountIds, resolveNapcatAccount, describeNapcatAccount } from "./accounts.js";
import { NapcatConfigSchema } from "./config-schema.js";
import { startMonitor, stopMonitor } from "./monitor.js";
import { createNapcatOutbound } from "./outbound.js";
import { buildNapcatAgentPrompt, messageToolHints } from "./prompt.js";

export function createNapcatChannel() {
  let monitorHandle: MonitorHandle | null = null;

  const channel = {
    id: "napcat",
    meta: {
      id: "napcat",
      label: "NapCat QQ",
      selectionLabel: "QQ (NapCat)",
      docsPath: "channels/napcat",
      blurb: "Connect to QQ via NapCat OneBot 11 WebSocket",
      aliases: ["qq", "napcat"],
      order: 100,
    },
    capabilities: {
      chatTypes: ["direct", "channel"] as ("direct" | "channel")[],
      polls: false,
      threads: false,
      media: true,
      reactions: false,
      edit: false,
      reply: true,
    },
    defaults: {
      queue: { debounceMs: 3000 },
    },
    reload: {
      configPrefixes: ["channels.napcat"],
    },
    config: {
      listAccountIds: listNapcatAccountIds,
      resolveAccount: resolveNapcatAccount,
      isEnabled: (account: ResolvedNapcatAccount) => account.enabled,
      isConfigured: (account: ResolvedNapcatAccount) => account.configured,
      describeAccount: (account: ResolvedNapcatAccount) => ({
        accountId: account.accountId,
        name: describeNapcatAccount(account),
        enabled: account.enabled,
        configured: account.configured,
      }),
    },
    configSchema: {
      schema: NapcatConfigSchema as unknown as Record<string, unknown>,
    },
    pairing: {
      idLabel: "qqUserId",
    },
    security: {
      resolveDmPolicy: () => ({
        policy: "allowlist",
        allowFromPath: "channels.napcat.allowUsers",
        approveHint: "Add QQ user ID to channels.napcat.allowUsers",
      }),
    },
    gateway: {
      async startAccount(ctx: {
        account: ResolvedNapcatAccount;
        abortSignal: AbortSignal;
        log?: { info: (msg: string) => void; warn: (msg: string) => void; error: (msg: string) => void };
      }) {
        const log = (...args: unknown[]) => ctx.log?.info(args.map(String).join(" "));
        const handle = await startMonitor(ctx.account, { log, onMessage: () => {} }, ctx.abortSignal);
        monitorHandle = handle;
        return handle;
      },
      async stopAccount(ctx: {
        account: ResolvedNapcatAccount;
      }) {
        if (monitorHandle) {
          await stopMonitor(monitorHandle);
          monitorHandle = null;
        }
      },
    },
    outbound: {
      deliveryMode: "direct" as const,
      textChunkLimit: 4000,
      chunkerMode: "markdown" as const,
      chunker(text: string, limit: number): string[] {
        if (!text) return [];
        if (text.length <= limit) return [text];
        const chunks: string[] = [];
        let remaining = text;
        while (remaining.length > 0) {
          if (remaining.length <= limit) {
            chunks.push(remaining);
            break;
          }
          let splitAt = remaining.lastIndexOf("\n\n", limit);
          if (splitAt <= 0) splitAt = remaining.lastIndexOf("\n", limit);
          if (splitAt <= 0) splitAt = limit;
          chunks.push(remaining.slice(0, splitAt));
          remaining = remaining.slice(splitAt).replace(/^\n+/, "");
        }
        return chunks;
      },
      async sendText(params: {
        cfg?: unknown;
        to: string;
        text: string;
        accountId?: string | null;
        replyTo?: number;
        log?: (...args: unknown[]) => void;
      }) {
        if (!monitorHandle) return { channel: "napcat", messageId: "" };
        const log = params.log ?? (() => {});
        const outbound = createNapcatOutbound({ client: monitorHandle.client, log });
        const result = await outbound.sendText(params);
        return { channel: "napcat", messageId: result ? String(result.messageId) : "" };
      },
      async sendMedia(params: {
        cfg?: unknown;
        to: string;
        text?: string;
        mediaUrl?: string;
        accountId?: string | null;
        log?: (...args: unknown[]) => void;
      }) {
        if (!monitorHandle) return { channel: "napcat", messageId: "" };
        const log = params.log ?? (() => {});
        const outbound = createNapcatOutbound({ client: monitorHandle.client, log });
        const result = await outbound.sendMedia(params);
        return { channel: "napcat", messageId: result ? String(result.messageId) : "" };
      },
    },
    agentPrompt: {
      systemPrompt: buildNapcatAgentPrompt,
      messageToolHints: messageToolHints,
    },
    groups: {
      resolveToolPolicy(_params: unknown) {
        return undefined;
      },
    },
    status: {
      collectStatusIssues(accounts: Array<{ accountId: string; enabled?: boolean; configured?: boolean }>) {
        const issues: Array<{ channel: string; accountId: string; kind: "config" | "intent" | "permissions" | "auth" | "runtime"; message: string }> = [];
        for (const snap of accounts) {
          if (!snap.configured) {
            issues.push({ channel: "napcat", accountId: snap.accountId, kind: "config", message: "NapCat not configured. Set channels.napcat.wsUrl." });
          }
          if (!snap.enabled) {
            issues.push({ channel: "napcat", accountId: snap.accountId, kind: "config", message: "NapCat channel is disabled." });
          }
        }
        return issues;
      },
    },
  };

  return channel;
}

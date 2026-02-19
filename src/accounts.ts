import type { NapcatConfig, ResolvedNapcatAccount } from "./types.js";
import { NapcatConfigSchema } from "./config-schema.js";

export const DEFAULT_ACCOUNT_ID = "default";

export function listNapcatAccountIds(_cfg: unknown): string[] {
  return [DEFAULT_ACCOUNT_ID];
}

export function resolveNapcatAccount(
  rawCfg: unknown,
  _accountId?: string | null
): ResolvedNapcatAccount {
  const result = NapcatConfigSchema.safeParse(rawCfg ?? {});
  const config: NapcatConfig = result.success
    ? result.data
    : NapcatConfigSchema.parse({});

  return {
    accountId: DEFAULT_ACCOUNT_ID,
    enabled: config.enabled,
    configured: isNapcatConfigured(config),
    config,
    selfId: config.selfId,
  };
}

export function isNapcatEnabled(cfg: NapcatConfig): boolean {
  return cfg.enabled;
}

export function isNapcatConfigured(cfg: NapcatConfig): boolean {
  return Boolean(cfg.wsUrl);
}

export function describeNapcatAccount(account: ResolvedNapcatAccount): string {
  if (!account.configured) return "NapCat QQ (not configured)";
  const id = account.selfId ? ` (QQ: ${account.selfId})` : "";
  return `NapCat QQ${id} → ${account.config.wsUrl}`;
}

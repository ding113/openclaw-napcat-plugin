import type { NapcatConfig } from "./types.js";

export function isGroupAllowed(groupId: string, config: NapcatConfig): boolean {
  if (config.allowGroups.length === 0) return true;
  return config.allowGroups.includes(groupId);
}

export function isUserAllowed(userId: string, config: NapcatConfig): boolean {
  if (config.allowUsers.length === 0) return true;
  return config.allowUsers.includes(userId);
}

export function isAdmin(userId: string, config: NapcatConfig): boolean {
  return config.adminUsers.includes(userId);
}

export function shouldProcessGroupMessage(
  ctx: {
    groupId: string;
    userId: string;
    isMentioned: boolean;
    isKeywordTriggered: boolean;
  },
  config: NapcatConfig,
): boolean {
  if (!isGroupAllowed(ctx.groupId, config)) return false;
  if (!config.requireMention) return true;
  return ctx.isMentioned || ctx.isKeywordTriggered || isAdmin(ctx.userId, config);
}

export function shouldProcessPrivateMessage(
  ctx: { userId: string },
  config: NapcatConfig,
): boolean {
  return isUserAllowed(ctx.userId, config);
}

import type { ApiClient } from "./send.js";
import type { GetGroupMemberInfoResult } from "./onebot-types.js";

export interface MemberInfo {
  nickname: string;
  card: string;
  role: "owner" | "admin" | "member";
  userId: number;
}

export interface HistoryEntry {
  senderName: string;
  senderId: number;
  text: string;
  timestamp: number;
}

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface CacheEntry {
  info: MemberInfo;
  cachedAt: number;
}

export class GroupMemberCache {
  private _map = new Map<string, CacheEntry>();

  get(groupId: number, userId: number): MemberInfo | null {
    const entry = this._map.get(`${groupId}:${userId}`);
    if (!entry) return null;
    if (Date.now() - entry.cachedAt > CACHE_TTL_MS) {
      this._map.delete(`${groupId}:${userId}`);
      return null;
    }
    return entry.info;
  }

  set(groupId: number, userId: number, info: MemberInfo): void {
    this._map.set(`${groupId}:${userId}`, { info, cachedAt: Date.now() });
  }

  clear(): void {
    this._map.clear();
  }
}

export async function resolveGroupMemberInfo(
  client: ApiClient,
  groupId: number,
  userId: number,
  cache: GroupMemberCache,
): Promise<MemberInfo> {
  const cached = cache.get(groupId, userId);
  if (cached) return cached;

  try {
    const res = await client.callApi<GetGroupMemberInfoResult>(
      "get_group_member_info",
      { group_id: groupId, user_id: userId },
    );
    const info: MemberInfo = {
      nickname: res.nickname,
      card: res.card,
      role: res.role,
      userId: res.user_id,
    };
    cache.set(groupId, userId, info);
    return info;
  } catch {
    return { nickname: String(userId), card: "", role: "member", userId };
  }
}

export function formatSenderIdentity(info: MemberInfo): string {
  const name = info.card || info.nickname;
  return `${name}(${info.userId})`;
}

export function buildGroupContext(history: HistoryEntry[]): string {
  if (history.length === 0) return "";
  const lines = history.map((e) => `[${e.senderName}] ${e.text}`);
  return `--- 群聊上下文 ---\n${lines.join("\n")}`;
}

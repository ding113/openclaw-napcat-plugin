import type { OneBotSegment } from "./onebot-types.js";

export type { OneBotSegment };

export interface NapcatConfig {
  enabled: boolean;
  wsUrl: string;
  token?: string;
  selfId?: string;
  allowGroups: string[];
  allowUsers: string[];
  adminUsers: string[];
  requireMention: boolean;
  keywordTriggers: Array<{ pattern: string; flags?: string }>;
  throttle: { debounceMs: number; maxQueueSize: number };
  reconnect: { maxRetries: number; baseDelayMs: number; maxDelayMs: number };
  maxForwardDepth: number;
  historyLimit: number;
}

export interface ResolvedNapcatAccount {
  accountId: string;
  enabled: boolean;
  configured: boolean;
  config: NapcatConfig;
  selfId?: string;
}

export interface NapcatMessageContext {
  messageId: number;
  userId: string;
  groupId?: string;
  nickname: string;
  card?: string;
  role?: "owner" | "admin" | "member";
  messageType: "private" | "group";
  rawSegments: OneBotSegment[];
  plainText: string;
  replyToId?: number;
  replyToSeq?: number;
  forwardId?: string;
  imageUrls: string[];
  faceIds: number[];
  atTargets: string[];
  timestamp: number;
}

export interface NapcatSendResult {
  messageId: number;
}

export interface MediaInfo {
  path: string;
  contentType: string;
  size?: number;
  placeholder: string;
}

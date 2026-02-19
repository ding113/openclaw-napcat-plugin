import { parseSegments } from "./segments.js";
import { shouldProcessGroupMessage, shouldProcessPrivateMessage } from "./policy.js";
import type { MessageDedup } from "./dedup.js";
import type { KeywordMatcher } from "./keyword.js";
import type { NapcatConfig, NapcatMessageContext } from "./types.js";
import type {
  OneBotEvent,
  OneBotMessageEvent,
  OneBotGroupMessageEvent,
} from "./onebot-types.js";

export interface BotDeps {
  selfId: number;
  config: NapcatConfig;
  dedup: MessageDedup;
  keywordMatcher: KeywordMatcher;
  log: (...args: unknown[]) => void;
  onMessage: (ctx: NapcatMessageContext) => void;
}

export function handleOneBotEvent(event: OneBotEvent, deps: BotDeps): void {
  if (event.post_type === "message") {
    handleMessage(event, deps);
  }
}

function handleMessage(event: OneBotMessageEvent, deps: BotDeps): void {
  if (event.user_id === deps.selfId) return;
  if (deps.dedup.isDuplicate(event.message_id)) return;

  const parsed = parseSegments(event.message);

  const ctx: NapcatMessageContext = {
    messageId: event.message_id,
    userId: String(event.user_id),
    groupId:
      event.message_type === "group"
        ? String((event as OneBotGroupMessageEvent).group_id)
        : undefined,
    nickname: event.sender.nickname,
    card: event.sender.card,
    role: event.sender.role,
    messageType: event.message_type,
    rawSegments: event.message,
    plainText: parsed.plainText,
    replyToId: parsed.replyToId,
    replyToSeq: parsed.replyToSeq,
    forwardId: parsed.forwardId,
    imageUrls: parsed.imageUrls,
    faceIds: parsed.faceIds,
    atTargets: parsed.atTargets,
    timestamp: event.time,
  };

  if (event.message_type === "group") {
    const isMentioned = parsed.atTargets.includes(String(deps.selfId));
    const isKeywordTriggered = deps.keywordMatcher.matches(ctx.plainText);
    const allowed = shouldProcessGroupMessage(
      {
        groupId: ctx.groupId!,
        userId: ctx.userId,
        isMentioned,
        isKeywordTriggered,
      },
      deps.config,
    );
    if (!allowed) return;
  } else {
    if (!shouldProcessPrivateMessage({ userId: ctx.userId }, deps.config)) return;
  }

  deps.onMessage(ctx);
}

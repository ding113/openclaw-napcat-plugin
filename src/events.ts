import type {
  OneBotNoticeEvent,
  OneBotGroupBanNotice,
  OneBotGroupRecallNotice,
  OneBotFriendRecallNotice,
  OneBotPokeNotice,
  OneBotGroupUploadNotice,
} from "./onebot-types.js";
import { sendPoke } from "./send.js";

export interface EventHandlerDeps {
  selfId: number;
  log: (...args: unknown[]) => void;
  client: { callApi<T>(action: string, params: Record<string, unknown>): Promise<T> };
}

export async function handleNoticeEvent(
  event: OneBotNoticeEvent,
  deps: EventHandlerDeps,
): Promise<void> {
  switch (event.notice_type) {
    case "group_ban":
      return handleGroupBan(event, deps);
    case "group_recall":
      await handleGroupRecall(event, deps);
      return;
    case "friend_recall":
      return handleFriendRecall(event, deps);
    case "notify":
      return handlePoke(event, deps);
    case "group_upload":
      return handleGroupUpload(event, deps);
    default:
      deps.log(`Unhandled notice type: ${(event as Record<string, unknown>).notice_type}`);
  }
}

export async function handleGroupBan(
  event: OneBotGroupBanNotice,
  deps: EventHandlerDeps,
): Promise<void> {
  if (event.user_id === deps.selfId) {
    if (event.sub_type === "ban") {
      deps.log(`Bot was muted in group ${event.group_id} for ${event.duration}s`);
    } else {
      deps.log(`Bot was unmuted in group ${event.group_id}`);
    }
  } else {
    if (event.sub_type === "ban") {
      deps.log(`User ${event.user_id} was banned in group ${event.group_id} for ${event.duration}s`);
    } else {
      deps.log(`User ${event.user_id} was unbanned in group ${event.group_id}`);
    }
  }
}

export async function handleGroupRecall(
  event: OneBotGroupRecallNotice,
  deps: EventHandlerDeps,
): Promise<string> {
  deps.log(`Message ${event.message_id} recalled in group ${event.group_id} by user ${event.operator_id}`);
  return `[用户${event.user_id}撤回了一条消息]`;
}

export async function handleFriendRecall(
  event: OneBotFriendRecallNotice,
  deps: EventHandlerDeps,
): Promise<void> {
  deps.log(`Message ${event.message_id} recalled by friend ${event.user_id}`);
}

export async function handlePoke(
  event: OneBotPokeNotice,
  deps: EventHandlerDeps,
): Promise<void> {
  if (event.target_id !== deps.selfId) return;

  if (event.group_id != null) {
    await sendPoke(deps.client, event.group_id, event.user_id);
  }
  deps.log(`Bot was poked by ${event.user_id}`);
}

export async function handleGroupUpload(
  event: OneBotGroupUploadNotice,
  deps: EventHandlerDeps,
): Promise<void> {
  deps.log(`File uploaded in group ${event.group_id}: ${event.file.name} (${event.file.size} bytes)`);
}

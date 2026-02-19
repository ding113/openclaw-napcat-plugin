import type { ApiClient } from "./send.js";
import type { OneBotSegment } from "./onebot-types.js";
import { segmentsToPlainText } from "./segments.js";

export interface ChatHistoryEntry {
  senderName: string;
  senderId: string;
  text: string;
  timestamp: number;
  messageId: number;
}

interface HistoryMessage {
  message_id: number;
  user_id: number;
  message: OneBotSegment[];
  sender: { nickname: string; card?: string; user_id: number };
  time: number;
}

export async function fetchGroupHistory(
  client: ApiClient,
  groupId: number,
  limit: number,
): Promise<ChatHistoryEntry[]> {
  try {
    const res = await client.callApi<{ messages: HistoryMessage[] }>(
      "get_group_msg_history",
      { group_id: groupId, count: limit },
    );
    return res.messages
      .map((m) => ({
        senderName: m.sender.card || m.sender.nickname,
        senderId: String(m.sender.user_id),
        text: segmentsToPlainText(m.message),
        timestamp: m.time,
        messageId: m.message_id,
      }))
      .sort((a, b) => a.timestamp - b.timestamp);
  } catch {
    return [];
  }
}

export function formatHistoryContext(entries: ChatHistoryEntry[]): string {
  if (entries.length === 0) return "";
  return entries
    .map((e) => `[${e.senderName}(${e.senderId})] ${e.text}`)
    .join("\n");
}

export function recordHistoryEntry(
  histories: Map<string, ChatHistoryEntry[]>,
  chatId: string,
  entry: ChatHistoryEntry,
  maxSize: number,
): void {
  let arr = histories.get(chatId);
  if (!arr) {
    arr = [];
    histories.set(chatId, arr);
  }
  arr.push(entry);
  while (arr.length > maxSize) {
    arr.shift();
  }
}

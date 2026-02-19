import type { ApiClient } from "./send.js";
import type { OneBotSegment, GetForwardMsgResult } from "./onebot-types.js";
import { segmentsToPlainText } from "./segments.js";

export interface ForwardMessage {
  sender: { userId: number; nickname: string };
  content: string;
  rawSegments: OneBotSegment[];
  depth: number;
  time: number;
}

export interface ForwardParserOptions {
  maxDepth?: number;
  maxMessages?: number;
}

export async function parseForwardMessage(
  client: ApiClient,
  forwardId: string,
  options?: ForwardParserOptions,
): Promise<ForwardMessage[]> {
  const maxDepth = options?.maxDepth ?? 10;
  const maxMessages = options?.maxMessages ?? 500;
  const result: ForwardMessage[] = [];

  try {
    await recurse(client, forwardId, 0, result, maxDepth, maxMessages);
  } catch {
    return [];
  }

  return result;
}

async function recurse(
  client: ApiClient,
  forwardId: string,
  depth: number,
  result: ForwardMessage[],
  maxDepth: number,
  maxMessages: number,
): Promise<void> {
  const resp = await client.callApi<GetForwardMsgResult>("get_forward_msg", {
    id: forwardId,
  });

  for (const msg of resp.messages) {
    if (result.length >= maxMessages) {
      result[result.length - 1].content += "[消息过多已截断]";
      return;
    }

    const content = segmentsToPlainText(msg.content);
    result.push({
      sender: { userId: msg.sender.user_id, nickname: msg.sender.nickname },
      content,
      rawSegments: msg.content,
      depth,
      time: msg.time,
    });

    // Check for nested forward segments
    for (const seg of msg.content) {
      if (seg.type === "forward") {
        if (depth + 1 >= maxDepth) {
          result.push({
            sender: { userId: 0, nickname: "system" },
            content: "[已达最大转发深度]",
            rawSegments: [],
            depth: depth + 1,
            time: msg.time,
          });
        } else {
          await recurse(
            client,
            seg.data.id,
            depth + 1,
            result,
            maxDepth,
            maxMessages,
          );
        }
      }
    }
  }
}

export function formatForwardMessages(messages: ForwardMessage[]): string {
  return messages
    .map((m) => `${"  ".repeat(m.depth)}[${m.sender.nickname}] ${m.content}`)
    .join("\n");
}

import type { ApiClient } from "./send.js";
import type { NapcatSendResult } from "./types.js";
import { extractTargetFromTo } from "./targets.js";
import { stripMarkdown } from "./markdown.js";
import { buildSegments } from "./segments.js";
import { sendGroupMsg, sendPrivateMsg } from "./send.js";

export interface NapcatOutboundDeps {
  client: ApiClient;
  log: (...args: unknown[]) => void;
}

function chunkText(text: string, limit: number): string[] {
  if (!text) return [""];
  if (text.length <= limit) return [text];

  const paragraphs = text.split("\n\n");
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (current && current.length + 2 + para.length > limit) {
      chunks.push(current);
      current = "";
    }

    if (para.length <= limit) {
      current = current ? current + "\n\n" + para : para;
    } else {
      // Paragraph exceeds limit — flush current first
      if (current) {
        chunks.push(current);
        current = "";
      }
      // Split long paragraph at single newlines
      const lines = para.split("\n");
      for (const line of lines) {
        if (line.length <= limit) {
          if (current && current.length + 1 + line.length > limit) {
            chunks.push(current);
            current = line;
          } else {
            current = current ? current + "\n" + line : line;
          }
        } else {
          // Line exceeds limit — hard split
          if (current) {
            chunks.push(current);
            current = "";
          }
          for (let i = 0; i < line.length; i += limit) {
            chunks.push(line.slice(i, i + limit));
          }
        }
      }
    }
  }

  if (current) chunks.push(current);
  return chunks.length ? chunks : [""];
}

export function createNapcatOutbound(deps: NapcatOutboundDeps) {
  return {
    deliveryMode: "direct" as const,
    textChunkLimit: 4000,
    chunkerMode: "markdown" as const,

    chunker(text: string, limit: number): string[] {
      return chunkText(text, limit);
    },

    async sendText(params: {
      cfg?: unknown;
      to: string;
      text: string;
      accountId?: string | null;
      replyTo?: number;
      log?: (...args: unknown[]) => void;
    }): Promise<NapcatSendResult | null> {
      const { to, text, replyTo } = params;
      const target = extractTargetFromTo(to);
      if (!target) {
        deps.log("[outbound] invalid target:", to);
        return null;
      }

      try {
        const plain = stripMarkdown(text);
        const segments = buildSegments(plain, replyTo != null ? { replyTo } : undefined);
        const id = Number(target.id);

        if (target.type === "group") {
          return await sendGroupMsg(deps.client, id, segments);
        }
        return await sendPrivateMsg(deps.client, id, segments);
      } catch (err) {
        deps.log("[outbound] sendText error:", err);
        return null;
      }
    },

    async sendMedia(params: {
      cfg?: unknown;
      to: string;
      text?: string;
      mediaUrl?: string;
      accountId?: string | null;
      log?: (...args: unknown[]) => void;
    }): Promise<NapcatSendResult | null> {
      const { to, text, mediaUrl } = params;
      if (!mediaUrl) {
        deps.log("[outbound] missing mediaUrl");
        return null;
      }
      const target = extractTargetFromTo(to);
      if (!target) {
        deps.log("[outbound] invalid target:", to);
        return null;
      }

      try {
        const id = Number(target.id);
        const send = target.type === "group"
          ? (segs: Parameters<typeof sendGroupMsg>[2]) => sendGroupMsg(deps.client, id, segs)
          : (segs: Parameters<typeof sendPrivateMsg>[2]) => sendPrivateMsg(deps.client, id, segs);

        // Send text first if provided
        if (text) {
          const plain = stripMarkdown(text);
          const textSegments = buildSegments(plain);
          await send(textSegments);
        }

        // Send image
        const imageSegments = [{ type: "image" as const, data: { file: mediaUrl } }];
        return await send(imageSegments);
      } catch (err) {
        deps.log("[outbound] sendMedia error:", err);
        return null;
      }
    },
  };
}

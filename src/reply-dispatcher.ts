import { stripMarkdown } from "./markdown.js";
import { buildSegments } from "./segments.js";
import { sendGroupMsg, sendPrivateMsg } from "./send.js";
import { extractTargetFromTo } from "./targets.js";

export interface ReplyDispatcherDeps {
  client: { callApi<T>(action: string, params: Record<string, unknown>): Promise<T> };
  log: (...args: unknown[]) => void;
}

export interface ReplyOptions {
  to: string;
  text: string;
  replyTo?: number;
  at?: string[];
}

export function createReplyDispatcher(deps: ReplyDispatcherDeps) {
  const { client, log } = deps;

  async function dispatch(options: ReplyOptions): Promise<void> {
    const stripped = stripMarkdown(options.text);
    const target = extractTargetFromTo(options.to);

    if (!target) {
      log(`invalid target: ${options.to}`);
      return;
    }

    const segOpts: { replyTo?: number; at?: string[] } = {};
    if (options.replyTo != null) segOpts.replyTo = options.replyTo;
    if (options.at && options.at.length > 0) segOpts.at = options.at;

    const segments = buildSegments(stripped, segOpts);

    try {
      if (target.type === "group") {
        await sendGroupMsg(client, Number(target.id), segments);
      } else {
        await sendPrivateMsg(client, Number(target.id), segments);
      }
      log(`sent to ${options.to}`);
    } catch (err) {
      log("send failed", err);
    }
  }

  function splitChunks(text: string, limit: number): string[] {
    const lines = text.split("\n");
    const chunks: string[] = [];
    let current = "";

    for (const line of lines) {
      const candidate = current ? current + "\n" + line : line;
      if (candidate.length > limit && current) {
        chunks.push(current);
        current = line;
      } else {
        current = candidate;
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  async function dispatchChunked(options: ReplyOptions, chunkLimit: number): Promise<void> {
    const stripped = stripMarkdown(options.text);
    const chunks = splitChunks(stripped, chunkLimit);

    for (let i = 0; i < chunks.length; i++) {
      const isFirst = i === 0;
      const chunkOpts: ReplyOptions = {
        to: options.to,
        text: chunks[i],
      };
      if (isFirst) {
        if (options.replyTo != null) chunkOpts.replyTo = options.replyTo;
        if (options.at) chunkOpts.at = options.at;
      }
      await dispatch({ ...chunkOpts, text: chunks[i] });
    }
  }

  return { dispatch, dispatchChunked };
}

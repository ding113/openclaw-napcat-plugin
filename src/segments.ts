import type { OneBotSegment } from "./onebot-types.js";

export interface ParsedSegments {
  plainText: string;
  imageUrls: string[];
  atTargets: string[];
  replyToId?: number;
  replyToSeq?: number;
  forwardId?: string;
  faceIds: number[];
}

export function parseSegments(segments: OneBotSegment[]): ParsedSegments {
  const result: ParsedSegments = {
    plainText: "",
    imageUrls: [],
    atTargets: [],
    replyToId: undefined,
    replyToSeq: undefined,
    forwardId: undefined,
    faceIds: [],
  };

  for (const seg of segments) {
    switch (seg.type) {
      case "text":
        result.plainText += seg.data.text;
        break;
      case "image":
        result.imageUrls.push(seg.data.url ?? seg.data.file);
        break;
      case "at":
        result.atTargets.push(seg.data.qq);
        break;
      case "reply":
        result.replyToId = Number(seg.data.id);
        result.replyToSeq = seg.data.seq != null ? Number(seg.data.seq) : undefined;
        break;
      case "forward":
        result.forwardId = seg.data.id;
        break;
      case "face":
        result.faceIds.push(Number(seg.data.id));
        break;
    }
  }

  return result;
}

export function buildSegments(
  text: string,
  options?: { replyTo?: number; at?: string[]; images?: string[] },
): OneBotSegment[] {
  const segments: OneBotSegment[] = [];

  if (options?.replyTo != null) {
    segments.push({ type: "reply", data: { id: String(options.replyTo) } });
  }
  if (options?.at) {
    for (const qq of options.at) {
      segments.push({ type: "at", data: { qq } });
    }
  }

  segments.push({ type: "text", data: { text } });

  if (options?.images) {
    for (const file of options.images) {
      segments.push({ type: "image", data: { file } });
    }
  }

  return segments;
}

export function segmentsToPlainText(segments: OneBotSegment[]): string {
  let out = "";
  for (const seg of segments) {
    switch (seg.type) {
      case "text":
        out += seg.data.text;
        break;
      case "face":
        out += "[表情]";
        break;
      case "image":
        out += "[图片]";
        break;
      case "at":
        out += `@${seg.data.name ?? seg.data.qq}`;
        break;
      case "reply":
        out += "[回复]";
        break;
      case "record":
        out += "[语音]";
        break;
      case "video":
        out += "[视频]";
        break;
      case "forward":
        out += "[转发消息]";
        break;
      case "json":
        out += "[JSON消息]";
        break;
      case "mface":
        out += seg.data.summary ?? "[表情包]";
        break;
      case "poke":
        out += "[戳一戳]";
        break;
      case "node":
        out += "[消息节点]";
        break;
    }
  }
  return out;
}

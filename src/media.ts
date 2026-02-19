import type { ApiClient } from "./send.js";
import type { OneBotSegment } from "./onebot-types.js";
import type { MediaInfo } from "./types.js";

export async function downloadImage(
  client: ApiClient,
  fileId: string,
): Promise<{ url: string; data: null } | null> {
  try {
    const resp = await client.callApi<{ file: string }>("get_image", { file: fileId });
    return { url: resp.file, data: null };
  } catch {
    return null;
  }
}

const MEDIA_MAP: Record<string, { contentType: string; placeholder: string }> = {
  image:  { contentType: "image",  placeholder: "[图片]" },
  record: { contentType: "record", placeholder: "[语音消息]" },
  video:  { contentType: "video",  placeholder: "[视频消息]" },
};

export async function resolveMediaFromSegments(
  _client: ApiClient,
  segments: OneBotSegment[],
): Promise<MediaInfo[]> {
  const results: MediaInfo[] = [];

  for (const seg of segments) {
    const meta = MEDIA_MAP[seg.type];
    if (!meta) continue;

    let path = "";
    if (seg.type === "image") {
      path = seg.data.url ?? seg.data.file;
    } else if (seg.type === "record") {
      path = seg.data.url ?? seg.data.file;
    } else if (seg.type === "video") {
      path = seg.data.url ?? seg.data.file;
    }

    results.push({
      path,
      contentType: meta.contentType,
      placeholder: meta.placeholder,
    });
  }

  return results;
}

export function buildImageSegment(source: string): OneBotSegment {
  return { type: "image", data: { file: source } };
}

export function buildFileSegment(url: string, name: string): OneBotSegment {
  return { type: "json", data: { data: JSON.stringify({ type: "file", url, name }) } };
}

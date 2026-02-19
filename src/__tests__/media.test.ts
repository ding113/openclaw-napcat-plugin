import { describe, it, expect, vi, beforeEach } from "vitest";
import type { OneBotClient } from "../onebot-client.js";
import type { OneBotSegment } from "../onebot-types.js";
import {
  downloadImage,
  resolveMediaFromSegments,
  buildImageSegment,
  buildFileSegment,
} from "../media.js";

function createMockClient() {
  return {
    callApi: vi.fn(),
  } as unknown as OneBotClient & { callApi: ReturnType<typeof vi.fn> };
}

describe("media module", () => {
  let client: ReturnType<typeof createMockClient>;

  beforeEach(() => {
    client = createMockClient();
  });

  describe("downloadImage", () => {
    it("calls get_image API and returns url for HTTP response", async () => {
      client.callApi.mockResolvedValue({ file: "https://example.com/img.png" });

      const result = await downloadImage(client, "abc123");

      expect(client.callApi).toHaveBeenCalledOnce();
      expect(client.callApi).toHaveBeenCalledWith("get_image", { file: "abc123" });
      expect(result).toEqual({ url: "https://example.com/img.png", data: null });
    });

    it("returns url and null data for local file path", async () => {
      client.callApi.mockResolvedValue({ file: "/tmp/images/abc.jpg" });

      const result = await downloadImage(client, "def456");

      expect(result).toEqual({ url: "/tmp/images/abc.jpg", data: null });
    });

    it("returns null on error", async () => {
      client.callApi.mockRejectedValue(new Error("API failed"));

      const result = await downloadImage(client, "bad-id");

      expect(result).toBeNull();
    });
  });

  describe("resolveMediaFromSegments", () => {
    it("extracts images from mixed segments", async () => {
      const segments: OneBotSegment[] = [
        { type: "text", data: { text: "hello" } },
        { type: "image", data: { file: "abc.jpg", url: "https://example.com/img.png" } },
        { type: "text", data: { text: "world" } },
      ];

      const result = await resolveMediaFromSegments(client, segments);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        path: "https://example.com/img.png",
        contentType: "image",
        placeholder: "[图片]",
      });
    });

    it("prefers data.url over data.file for image", async () => {
      const segments: OneBotSegment[] = [
        { type: "image", data: { file: "local.jpg", url: "https://cdn.example.com/pic.png" } },
      ];

      const result = await resolveMediaFromSegments(client, segments);

      expect(result[0]!.path).toBe("https://cdn.example.com/pic.png");
    });

    it("falls back to data.file when data.url is missing for image", async () => {
      const segments: OneBotSegment[] = [
        { type: "image", data: { file: "file:///tmp/img.jpg" } },
      ];

      const result = await resolveMediaFromSegments(client, segments);

      expect(result[0]!.path).toBe("file:///tmp/img.jpg");
    });

    it("extracts record as voice placeholder", async () => {
      const segments: OneBotSegment[] = [
        { type: "record", data: { file: "voice.amr", url: "https://example.com/voice.amr" } },
      ];

      const result = await resolveMediaFromSegments(client, segments);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        path: "https://example.com/voice.amr",
        contentType: "record",
        placeholder: "[语音消息]",
      });
    });

    it("extracts video as video placeholder", async () => {
      const segments: OneBotSegment[] = [
        { type: "video", data: { file: "vid.mp4", url: "https://example.com/vid.mp4" } },
      ];

      const result = await resolveMediaFromSegments(client, segments);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        path: "https://example.com/vid.mp4",
        contentType: "video",
        placeholder: "[视频消息]",
      });
    });

    it("skips non-media segments", async () => {
      const segments: OneBotSegment[] = [
        { type: "text", data: { text: "hello" } },
        { type: "face", data: { id: "1" } },
        { type: "at", data: { qq: "12345" } },
      ];

      const result = await resolveMediaFromSegments(client, segments);

      expect(result).toHaveLength(0);
    });

    it("handles missing url gracefully with fallback to file", async () => {
      const segments: OneBotSegment[] = [
        { type: "record", data: { file: "local.amr" } },
      ];

      const result = await resolveMediaFromSegments(client, segments);

      expect(result).toHaveLength(1);
      expect(result[0]!.path).toBe("local.amr");
    });

    it("returns placeholder MediaInfo with empty path when both url and file are empty", async () => {
      const segments: OneBotSegment[] = [
        { type: "image", data: { file: "" } },
      ];

      const result = await resolveMediaFromSegments(client, segments);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        path: "",
        contentType: "image",
        placeholder: "[图片]",
      });
    });

    it("handles multiple media segments", async () => {
      const segments: OneBotSegment[] = [
        { type: "image", data: { file: "a.jpg", url: "https://a.com/a.jpg" } },
        { type: "record", data: { file: "b.amr", url: "https://b.com/b.amr" } },
        { type: "video", data: { file: "c.mp4", url: "https://c.com/c.mp4" } },
      ];

      const result = await resolveMediaFromSegments(client, segments);

      expect(result).toHaveLength(3);
      expect(result[0]!.placeholder).toBe("[图片]");
      expect(result[1]!.placeholder).toBe("[语音消息]");
      expect(result[2]!.placeholder).toBe("[视频消息]");
    });
  });

  describe("buildImageSegment", () => {
    it("creates correct segment from URL", () => {
      const seg = buildImageSegment("https://example.com/photo.jpg");

      expect(seg).toEqual({
        type: "image",
        data: { file: "https://example.com/photo.jpg" },
      });
    });

    it("creates correct segment from base64", () => {
      const seg = buildImageSegment("base64://iVBORw0KGgo=");

      expect(seg).toEqual({
        type: "image",
        data: { file: "base64://iVBORw0KGgo=" },
      });
    });

    it("creates correct segment from file path", () => {
      const seg = buildImageSegment("file:///tmp/photo.png");

      expect(seg).toEqual({
        type: "image",
        data: { file: "file:///tmp/photo.png" },
      });
    });
  });

  describe("buildFileSegment", () => {
    it("creates json segment with file info", () => {
      const seg = buildFileSegment("https://example.com/doc.pdf", "report.pdf");

      expect(seg).toEqual({
        type: "json",
        data: {
          data: JSON.stringify({ type: "file", url: "https://example.com/doc.pdf", name: "report.pdf" }),
        },
      });
    });

    it("serializes data as valid JSON string", () => {
      const seg = buildFileSegment("https://x.com/f.zip", "archive.zip");
      const parsed = JSON.parse((seg.data as { data: string }).data);

      expect(parsed).toEqual({
        type: "file",
        url: "https://x.com/f.zip",
        name: "archive.zip",
      });
    });
  });
});

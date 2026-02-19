import { describe, it, expect, vi, beforeEach } from "vitest";
import type { OneBotClient } from "../onebot-client.js";
import type { OneBotSegment } from "../onebot-types.js";
import {
  sendPrivateMsg,
  sendGroupMsg,
  sendMsg,
  deleteMsg,
  getMsg,
  sendPoke,
  getLoginInfo,
} from "../send.js";

function createMockClient() {
  return {
    callApi: vi.fn(),
  } as unknown as OneBotClient & { callApi: ReturnType<typeof vi.fn> };
}

describe("send module", () => {
  let client: ReturnType<typeof createMockClient>;
  const segments: OneBotSegment[] = [{ type: "text", data: { text: "hello" } }];

  beforeEach(() => {
    client = createMockClient();
  });

  describe("sendPrivateMsg", () => {
    it("calls send_private_msg with correct params and returns messageId", async () => {
      client.callApi.mockResolvedValue({ message_id: 42 });

      const result = await sendPrivateMsg(client, 12345, segments);

      expect(client.callApi).toHaveBeenCalledOnce();
      expect(client.callApi).toHaveBeenCalledWith("send_private_msg", {
        user_id: 12345,
        message: segments,
      });
      expect(result).toEqual({ messageId: 42 });
    });

    it("propagates API error", async () => {
      client.callApi.mockRejectedValue(new Error("API retcode 1400"));
      await expect(sendPrivateMsg(client, 12345, segments)).rejects.toThrow("API retcode 1400");
    });
  });

  describe("sendGroupMsg", () => {
    it("calls send_group_msg with correct params and returns messageId", async () => {
      client.callApi.mockResolvedValue({ message_id: 99 });

      const result = await sendGroupMsg(client, 67890, segments);

      expect(client.callApi).toHaveBeenCalledOnce();
      expect(client.callApi).toHaveBeenCalledWith("send_group_msg", {
        group_id: 67890,
        message: segments,
      });
      expect(result).toEqual({ messageId: 99 });
    });

    it("propagates API error", async () => {
      client.callApi.mockRejectedValue(new Error("send failed"));
      await expect(sendGroupMsg(client, 67890, segments)).rejects.toThrow("send failed");
    });
  });

  describe("sendMsg", () => {
    it("routes to sendPrivateMsg when messageType is private", async () => {
      client.callApi.mockResolvedValue({ message_id: 10 });

      const result = await sendMsg(client, {
        messageType: "private",
        targetId: 111,
        segments,
      });

      expect(client.callApi).toHaveBeenCalledWith("send_private_msg", {
        user_id: 111,
        message: segments,
      });
      expect(result).toEqual({ messageId: 10 });
    });

    it("routes to sendGroupMsg when messageType is group", async () => {
      client.callApi.mockResolvedValue({ message_id: 20 });

      const result = await sendMsg(client, {
        messageType: "group",
        targetId: 222,
        segments,
      });

      expect(client.callApi).toHaveBeenCalledWith("send_group_msg", {
        group_id: 222,
        message: segments,
      });
      expect(result).toEqual({ messageId: 20 });
    });
  });

  describe("deleteMsg", () => {
    it("calls delete_msg with message_id", async () => {
      client.callApi.mockResolvedValue(null);

      await deleteMsg(client, 555);

      expect(client.callApi).toHaveBeenCalledOnce();
      expect(client.callApi).toHaveBeenCalledWith("delete_msg", {
        message_id: 555,
      });
    });

    it("propagates API error", async () => {
      client.callApi.mockRejectedValue(new Error("delete failed"));
      await expect(deleteMsg(client, 555)).rejects.toThrow("delete failed");
    });
  });

  describe("getMsg", () => {
    it("calls get_msg and returns raw data", async () => {
      const msgData = { message_id: 777, message: [], sender: {} };
      client.callApi.mockResolvedValue(msgData);

      const result = await getMsg(client, 777);

      expect(client.callApi).toHaveBeenCalledOnce();
      expect(client.callApi).toHaveBeenCalledWith("get_msg", {
        message_id: 777,
      });
      expect(result).toEqual(msgData);
    });
  });

  describe("sendPoke", () => {
    it("calls group_poke with group_id and user_id", async () => {
      client.callApi.mockResolvedValue(null);

      await sendPoke(client, 123456, 654321);

      expect(client.callApi).toHaveBeenCalledOnce();
      expect(client.callApi).toHaveBeenCalledWith("group_poke", {
        group_id: 123456,
        user_id: 654321,
      });
    });
  });

  describe("getLoginInfo", () => {
    it("calls get_login_info and returns result", async () => {
      client.callApi.mockResolvedValue({ user_id: 999, nickname: "Bot" });

      const result = await getLoginInfo(client);

      expect(client.callApi).toHaveBeenCalledOnce();
      expect(client.callApi).toHaveBeenCalledWith("get_login_info", {});
      expect(result).toEqual({ user_id: 999, nickname: "Bot" });
    });
  });
});

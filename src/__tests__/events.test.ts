import { describe, it, expect, vi, beforeEach } from "vitest";
import type {
  OneBotGroupBanNotice,
  OneBotGroupRecallNotice,
  OneBotFriendRecallNotice,
  OneBotPokeNotice,
  OneBotGroupUploadNotice,
  OneBotNoticeEvent,
} from "../onebot-types.js";

vi.mock("../send.js", () => ({
  sendPoke: vi.fn().mockResolvedValue(undefined),
}));

import { sendPoke } from "../send.js";
import {
  handleNoticeEvent,
  handleGroupBan,
  handleGroupRecall,
  handleFriendRecall,
  handlePoke,
  handleGroupUpload,
} from "../events.js";

const SELF_ID = 100000;

function createDeps() {
  return {
    selfId: SELF_ID,
    log: vi.fn(),
    client: { callApi: vi.fn().mockResolvedValue(undefined) },
  };
}

describe("events", () => {
  let deps: ReturnType<typeof createDeps>;

  beforeEach(() => {
    deps = createDeps();
    vi.clearAllMocks();
  });

  // --- handleNoticeEvent routing ---

  describe("handleNoticeEvent", () => {
    it("routes group_ban to handleGroupBan", async () => {
      const event: OneBotGroupBanNotice = {
        post_type: "notice",
        notice_type: "group_ban",
        sub_type: "ban",
        group_id: 999,
        operator_id: 1,
        user_id: SELF_ID,
        duration: 60,
        time: 0,
        self_id: SELF_ID,
      };
      await handleNoticeEvent(event, deps);
      expect(deps.log).toHaveBeenCalled();
    });

    it("routes group_recall to handleGroupRecall", async () => {
      const event: OneBotGroupRecallNotice = {
        post_type: "notice",
        notice_type: "group_recall",
        group_id: 999,
        user_id: 123,
        operator_id: 456,
        message_id: 789,
        time: 0,
        self_id: SELF_ID,
      };
      await handleNoticeEvent(event, deps);
      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("Message 789 recalled"),
      );
    });

    it("routes friend_recall to handleFriendRecall", async () => {
      const event: OneBotFriendRecallNotice = {
        post_type: "notice",
        notice_type: "friend_recall",
        user_id: 123,
        message_id: 456,
        time: 0,
        self_id: SELF_ID,
      };
      await handleNoticeEvent(event, deps);
      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("Message 456 recalled by friend 123"),
      );
    });

    it("routes poke (notify) to handlePoke", async () => {
      const event: OneBotPokeNotice = {
        post_type: "notice",
        notice_type: "notify",
        sub_type: "poke",
        group_id: 999,
        user_id: 123,
        target_id: SELF_ID,
        time: 0,
        self_id: SELF_ID,
      };
      await handleNoticeEvent(event, deps);
      expect(sendPoke).toHaveBeenCalled();
    });

    it("routes group_upload to handleGroupUpload", async () => {
      const event: OneBotGroupUploadNotice = {
        post_type: "notice",
        notice_type: "group_upload",
        group_id: 999,
        user_id: 123,
        file: { id: "f1", name: "test.txt", size: 1024, busid: 0 },
        time: 0,
        self_id: SELF_ID,
      };
      await handleNoticeEvent(event, deps);
      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("test.txt"),
      );
    });

    it("unknown notice type logs and does not throw", async () => {
      const event = {
        post_type: "notice",
        notice_type: "unknown_type",
        time: 0,
        self_id: SELF_ID,
      } as unknown as OneBotNoticeEvent;

      await expect(handleNoticeEvent(event, deps)).resolves.toBeUndefined();
      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("unknown_type"),
      );
    });
  });

  // --- handleGroupBan ---

  describe("handleGroupBan", () => {
    it("logs warning when bot is muted", async () => {
      const event: OneBotGroupBanNotice = {
        post_type: "notice",
        notice_type: "group_ban",
        sub_type: "ban",
        group_id: 999,
        operator_id: 1,
        user_id: SELF_ID,
        duration: 120,
        time: 0,
        self_id: SELF_ID,
      };
      await handleGroupBan(event, deps);
      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("Bot was muted in group 999 for 120s"),
      );
    });

    it("logs info when bot is unmuted", async () => {
      const event: OneBotGroupBanNotice = {
        post_type: "notice",
        notice_type: "group_ban",
        sub_type: "lift_ban",
        group_id: 999,
        operator_id: 1,
        user_id: SELF_ID,
        duration: 0,
        time: 0,
        self_id: SELF_ID,
      };
      await handleGroupBan(event, deps);
      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("Bot was unmuted in group 999"),
      );
    });

    it("logs info when other user is banned", async () => {
      const event: OneBotGroupBanNotice = {
        post_type: "notice",
        notice_type: "group_ban",
        sub_type: "ban",
        group_id: 999,
        operator_id: 1,
        user_id: 77777,
        duration: 300,
        time: 0,
        self_id: SELF_ID,
      };
      await handleGroupBan(event, deps);
      expect(deps.log).toHaveBeenCalled();
      // Should NOT contain "Bot was muted"
      const logMsg = deps.log.mock.calls[0][0] as string;
      expect(logMsg).not.toContain("Bot was muted");
      expect(logMsg).not.toContain("Bot was unmuted");
    });
  });

  // --- handleGroupRecall ---

  describe("handleGroupRecall", () => {
    it("logs recall info and returns description", async () => {
      const event: OneBotGroupRecallNotice = {
        post_type: "notice",
        notice_type: "group_recall",
        group_id: 999,
        user_id: 123,
        operator_id: 456,
        message_id: 789,
        time: 0,
        self_id: SELF_ID,
      };
      const result = await handleGroupRecall(event, deps);
      expect(deps.log).toHaveBeenCalledWith(
        "Message 789 recalled in group 999 by user 456",
      );
      expect(result).toBe("[用户123撤回了一条消息]");
    });
  });

  // --- handleFriendRecall ---

  describe("handleFriendRecall", () => {
    it("logs recall info", async () => {
      const event: OneBotFriendRecallNotice = {
        post_type: "notice",
        notice_type: "friend_recall",
        user_id: 123,
        message_id: 456,
        time: 0,
        self_id: SELF_ID,
      };
      await handleFriendRecall(event, deps);
      expect(deps.log).toHaveBeenCalledWith(
        "Message 456 recalled by friend 123",
      );
    });
  });

  // --- handlePoke ---

  describe("handlePoke", () => {
    it("sends poke back when bot is poked in group", async () => {
      const event: OneBotPokeNotice = {
        post_type: "notice",
        notice_type: "notify",
        sub_type: "poke",
        group_id: 999,
        user_id: 123,
        target_id: SELF_ID,
        time: 0,
        self_id: SELF_ID,
      };
      await handlePoke(event, deps);
      expect(sendPoke).toHaveBeenCalledWith(deps.client, 999, 123);
      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("Bot was poked by 123"),
      );
    });

    it("logs when bot is poked outside group (no poke back)", async () => {
      const event: OneBotPokeNotice = {
        post_type: "notice",
        notice_type: "notify",
        sub_type: "poke",
        user_id: 123,
        target_id: SELF_ID,
        time: 0,
        self_id: SELF_ID,
      };
      await handlePoke(event, deps);
      expect(sendPoke).not.toHaveBeenCalled();
      expect(deps.log).toHaveBeenCalledWith(
        expect.stringContaining("Bot was poked by 123"),
      );
    });

    it("ignores poke targeting other users", async () => {
      const event: OneBotPokeNotice = {
        post_type: "notice",
        notice_type: "notify",
        sub_type: "poke",
        group_id: 999,
        user_id: 123,
        target_id: 77777,
        time: 0,
        self_id: SELF_ID,
      };
      await handlePoke(event, deps);
      expect(sendPoke).not.toHaveBeenCalled();
      expect(deps.log).not.toHaveBeenCalled();
    });
  });

  // --- handleGroupUpload ---

  describe("handleGroupUpload", () => {
    it("logs file upload info", async () => {
      const event: OneBotGroupUploadNotice = {
        post_type: "notice",
        notice_type: "group_upload",
        group_id: 999,
        user_id: 123,
        file: { id: "f1", name: "report.pdf", size: 2048, busid: 0 },
        time: 0,
        self_id: SELF_ID,
      };
      await handleGroupUpload(event, deps);
      expect(deps.log).toHaveBeenCalledWith(
        "File uploaded in group 999: report.pdf (2048 bytes)",
      );
    });
  });
});

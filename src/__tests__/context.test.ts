import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { OneBotClient } from "../onebot-client.js";
import type { GetGroupMemberInfoResult } from "../onebot-types.js";
import {
  GroupMemberCache,
  resolveGroupMemberInfo,
  formatSenderIdentity,
  buildGroupContext,
  type MemberInfo,
  type HistoryEntry,
} from "../context.js";

// ─── GroupMemberCache ───

describe("GroupMemberCache", () => {
  let cache: GroupMemberCache;

  beforeEach(() => {
    vi.useFakeTimers();
    cache = new GroupMemberCache();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns null for uncached entry", () => {
    expect(cache.get(111, 222)).toBeNull();
  });

  it("returns info after set", () => {
    const info: MemberInfo = { nickname: "Alice", card: "A", role: "admin", userId: 222 };
    cache.set(111, 222, info);
    expect(cache.get(111, 222)).toEqual(info);
  });

  it("returns null for expired entry", () => {
    const info: MemberInfo = { nickname: "Bob", card: "", role: "member", userId: 333 };
    cache.set(111, 333, info);

    // advance 10 minutes + 1ms
    vi.advanceTimersByTime(10 * 60 * 1000 + 1);

    expect(cache.get(111, 333)).toBeNull();
  });

  it("returns info within TTL", () => {
    const info: MemberInfo = { nickname: "Bob", card: "", role: "member", userId: 333 };
    cache.set(111, 333, info);

    // advance 9 minutes 59 seconds
    vi.advanceTimersByTime(10 * 60 * 1000 - 1000);

    expect(cache.get(111, 333)).toEqual(info);
  });

  it("clear empties all entries", () => {
    cache.set(1, 2, { nickname: "X", card: "", role: "member", userId: 2 });
    cache.set(3, 4, { nickname: "Y", card: "", role: "owner", userId: 4 });
    cache.clear();
    expect(cache.get(1, 2)).toBeNull();
    expect(cache.get(3, 4)).toBeNull();
  });
});

// ─── resolveGroupMemberInfo ───

describe("resolveGroupMemberInfo", () => {
  let cache: GroupMemberCache;
  let mockClient: { callApi: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    cache = new GroupMemberCache();
    mockClient = { callApi: vi.fn() };
  });

  it("returns cached info on cache hit", async () => {
    const info: MemberInfo = { nickname: "Cached", card: "C", role: "admin", userId: 42 };
    cache.set(100, 42, info);

    const result = await resolveGroupMemberInfo(
      mockClient as unknown as OneBotClient,
      100,
      42,
      cache,
    );

    expect(result).toEqual(info);
    expect(mockClient.callApi).not.toHaveBeenCalled();
  });

  it("calls API on cache miss and caches result", async () => {
    const apiResult: GetGroupMemberInfoResult = {
      group_id: 100,
      user_id: 55,
      nickname: "FromAPI",
      card: "CardName",
      sex: "male",
      age: 25,
      area: "",
      join_time: 0,
      last_sent_time: 0,
      level: "1",
      role: "owner",
      unfriendly: false,
      title: "",
      title_expire_time: 0,
      card_changeable: false,
    };
    mockClient.callApi.mockResolvedValue(apiResult);

    const result = await resolveGroupMemberInfo(
      mockClient as unknown as OneBotClient,
      100,
      55,
      cache,
    );

    expect(mockClient.callApi).toHaveBeenCalledWith("get_group_member_info", {
      group_id: 100,
      user_id: 55,
    });
    expect(result).toEqual({
      nickname: "FromAPI",
      card: "CardName",
      role: "owner",
      userId: 55,
    });
    // verify cached
    expect(cache.get(100, 55)).toEqual(result);
  });

  it("returns fallback on API error", async () => {
    mockClient.callApi.mockRejectedValue(new Error("network error"));

    const result = await resolveGroupMemberInfo(
      mockClient as unknown as OneBotClient,
      100,
      77,
      cache,
    );

    expect(result).toEqual({
      nickname: "77",
      card: "",
      role: "member",
      userId: 77,
    });
  });
});

// ─── formatSenderIdentity ───

describe("formatSenderIdentity", () => {
  it("uses card when non-empty", () => {
    const info: MemberInfo = { nickname: "Nick", card: "MyCard", role: "member", userId: 10 };
    expect(formatSenderIdentity(info)).toBe("MyCard(10)");
  });

  it("uses nickname when card is empty", () => {
    const info: MemberInfo = { nickname: "Nick", card: "", role: "admin", userId: 20 };
    expect(formatSenderIdentity(info)).toBe("Nick(20)");
  });
});

// ─── buildGroupContext ───

describe("buildGroupContext", () => {
  it("formats entries correctly", () => {
    const history: HistoryEntry[] = [
      { senderName: "Alice", senderId: 1, text: "hello", timestamp: 1000 },
      { senderName: "Bob", senderId: 2, text: "hi there", timestamp: 2000 },
    ];
    const result = buildGroupContext(history);
    expect(result).toBe(
      "--- 群聊上下文 ---\n[Alice] hello\n[Bob] hi there",
    );
  });

  it("returns empty string for empty history", () => {
    expect(buildGroupContext([])).toBe("");
  });
});

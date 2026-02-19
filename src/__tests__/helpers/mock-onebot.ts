import type {
  OneBotGroupMessageEvent,
  OneBotPrivateMessageEvent,
  OneBotGroupBanNotice,
  OneBotGroupRecallNotice,
  OneBotPokeNotice,
  OneBotApiResponse,
  OneBotSegment,
} from "../../onebot-types.js";

let _id = 10000;
const nextId = () => ++_id;

export function makeGroupMessage(
  overrides: Partial<OneBotGroupMessageEvent> = {}
): OneBotGroupMessageEvent {
  return {
    post_type: "message",
    message_type: "group",
    sub_type: "normal",
    message_id: nextId(),
    group_id: 123456789,
    user_id: 987654321,
    anonymous: null,
    message: [{ type: "text", data: { text: "hello" } }] as OneBotSegment[],
    raw_message: "hello",
    font: 0,
    sender: {
      user_id: 987654321,
      nickname: "TestUser",
      card: "TestCard",
      role: "member",
    },
    time: Math.floor(Date.now() / 1000),
    self_id: 111111111,
    ...overrides,
  };
}

export function makePrivateMessage(
  overrides: Partial<OneBotPrivateMessageEvent> = {}
): OneBotPrivateMessageEvent {
  return {
    post_type: "message",
    message_type: "private",
    sub_type: "friend",
    message_id: nextId(),
    user_id: 987654321,
    message: [{ type: "text", data: { text: "hello" } }] as OneBotSegment[],
    raw_message: "hello",
    font: 0,
    sender: {
      user_id: 987654321,
      nickname: "TestUser",
    },
    time: Math.floor(Date.now() / 1000),
    self_id: 111111111,
    ...overrides,
  };
}

export function makeGroupBanNotice(
  overrides: Partial<OneBotGroupBanNotice> = {}
): OneBotGroupBanNotice {
  return {
    post_type: "notice",
    notice_type: "group_ban",
    sub_type: "ban",
    group_id: 123456789,
    operator_id: 111111111,
    user_id: 987654321,
    duration: 600,
    time: Math.floor(Date.now() / 1000),
    self_id: 111111111,
    ...overrides,
  };
}

export function makeGroupRecallNotice(
  overrides: Partial<OneBotGroupRecallNotice> = {}
): OneBotGroupRecallNotice {
  return {
    post_type: "notice",
    notice_type: "group_recall",
    group_id: 123456789,
    user_id: 987654321,
    operator_id: 987654321,
    message_id: nextId(),
    time: Math.floor(Date.now() / 1000),
    self_id: 111111111,
    ...overrides,
  };
}

export function makePokeNotice(
  overrides: Partial<OneBotPokeNotice> = {}
): OneBotPokeNotice {
  return {
    post_type: "notice",
    notice_type: "notify",
    sub_type: "poke",
    group_id: 123456789,
    user_id: 987654321,
    target_id: 111111111,
    time: Math.floor(Date.now() / 1000),
    self_id: 111111111,
    ...overrides,
  };
}

export function makeApiResponse<T>(
  echo: string,
  data: T,
  retcode = 0
): OneBotApiResponse<T> {
  return {
    status: retcode === 0 ? "ok" : "failed",
    retcode,
    data,
    echo,
  };
}

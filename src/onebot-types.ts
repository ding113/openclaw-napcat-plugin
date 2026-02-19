export interface TextSegment {
  type: "text";
  data: { text: string };
}

export interface FaceSegment {
  type: "face";
  data: { id: string };
}

export interface ImageSegment {
  type: "image";
  data: {
    file: string;
    type?: "flash";
    url?: string;
    cache?: "0" | "1";
    proxy?: "0" | "1";
    timeout?: string;
  };
}

export interface AtSegment {
  type: "at";
  data: { qq: string; name?: string };
}

export interface ReplySegment {
  type: "reply";
  data: { id: string; seq?: string };
}

export interface ForwardSegment {
  type: "forward";
  data: { id: string };
}

export interface NodeSegment {
  type: "node";
  data:
    | { id: string }
    | {
        user_id: string;
        nickname: string;
        content: OneBotSegment[];
      };
}

export interface RecordSegment {
  type: "record";
  data: { file: string; magic?: "0" | "1"; url?: string; cache?: "0" | "1"; proxy?: "0" | "1"; timeout?: string };
}

export interface VideoSegment {
  type: "video";
  data: { file: string; url?: string };
}

export interface JsonSegment {
  type: "json";
  data: { data: string };
}

export interface MfaceSegment {
  type: "mface";
  data: { emoji_id: string; emoji_package_id: string; key: string; summary?: string };
}

export interface PokeSegment {
  type: "poke";
  data: { type: string; id: string; name?: string };
}

export type OneBotSegment =
  | TextSegment
  | FaceSegment
  | ImageSegment
  | AtSegment
  | ReplySegment
  | ForwardSegment
  | NodeSegment
  | RecordSegment
  | VideoSegment
  | JsonSegment
  | MfaceSegment
  | PokeSegment;

export interface OneBotSender {
  user_id: number;
  nickname: string;
  card?: string;
  sex?: "male" | "female" | "unknown";
  age?: number;
  area?: string;
  level?: string;
  role?: "owner" | "admin" | "member";
  title?: string;
}

export interface OneBotPrivateMessageEvent {
  post_type: "message";
  message_type: "private";
  sub_type: "friend" | "group" | "other";
  message_id: number;
  user_id: number;
  message: OneBotSegment[];
  raw_message: string;
  font: number;
  sender: OneBotSender;
  time: number;
  self_id: number;
}

export interface OneBotGroupMessageEvent {
  post_type: "message";
  message_type: "group";
  sub_type: "normal" | "anonymous" | "notice";
  message_id: number;
  group_id: number;
  user_id: number;
  anonymous: null | { id: number; name: string; flag: string };
  message: OneBotSegment[];
  raw_message: string;
  font: number;
  sender: OneBotSender;
  time: number;
  self_id: number;
}

export type OneBotMessageEvent = OneBotPrivateMessageEvent | OneBotGroupMessageEvent;

export interface OneBotGroupBanNotice {
  post_type: "notice";
  notice_type: "group_ban";
  sub_type: "ban" | "lift_ban";
  group_id: number;
  operator_id: number;
  user_id: number;
  duration: number;
  time: number;
  self_id: number;
}

export interface OneBotGroupRecallNotice {
  post_type: "notice";
  notice_type: "group_recall";
  group_id: number;
  user_id: number;
  operator_id: number;
  message_id: number;
  time: number;
  self_id: number;
}

export interface OneBotFriendRecallNotice {
  post_type: "notice";
  notice_type: "friend_recall";
  user_id: number;
  message_id: number;
  time: number;
  self_id: number;
}

export interface OneBotPokeNotice {
  post_type: "notice";
  notice_type: "notify";
  sub_type: "poke";
  group_id?: number;
  user_id: number;
  target_id: number;
  time: number;
  self_id: number;
}

export interface OneBotGroupUploadNotice {
  post_type: "notice";
  notice_type: "group_upload";
  group_id: number;
  user_id: number;
  file: { id: string; name: string; size: number; busid: number };
  time: number;
  self_id: number;
}

export type OneBotNoticeEvent =
  | OneBotGroupBanNotice
  | OneBotGroupRecallNotice
  | OneBotFriendRecallNotice
  | OneBotPokeNotice
  | OneBotGroupUploadNotice;

export interface OneBotLifecycleMetaEvent {
  post_type: "meta_event";
  meta_event_type: "lifecycle";
  sub_type: "enable" | "disable" | "connect";
  time: number;
  self_id: number;
}

export interface OneBotHeartbeatMetaEvent {
  post_type: "meta_event";
  meta_event_type: "heartbeat";
  status: { online: boolean; good: boolean };
  interval: number;
  time: number;
  self_id: number;
}

export type OneBotMetaEvent = OneBotLifecycleMetaEvent | OneBotHeartbeatMetaEvent;

export type OneBotEvent = OneBotMessageEvent | OneBotNoticeEvent | OneBotMetaEvent;

export interface OneBotApiRequest {
  action: string;
  params: Record<string, unknown>;
  echo: string;
}

export interface OneBotApiResponse<T = unknown> {
  status: "ok" | "failed";
  retcode: number;
  data: T;
  echo: string;
  msg?: string;
  wording?: string;
}

export interface GetGroupMsgHistoryParams {
  group_id: number;
  message_seq?: number;
  count?: number;
  reverseOrder?: boolean;
}

export interface GroupPokeParams {
  group_id: number;
  user_id: number;
}

export interface FriendPokeParams {
  user_id: number;
}

export interface GetGroupFileUrlParams {
  group_id: number;
  file_id: string;
  busid?: number;
}

export interface GetLoginInfoResult {
  user_id: number;
  nickname: string;
}

export interface GetGroupMemberInfoResult {
  group_id: number;
  user_id: number;
  nickname: string;
  card: string;
  sex: string;
  age: number;
  area: string;
  join_time: number;
  last_sent_time: number;
  level: string;
  role: "owner" | "admin" | "member";
  unfriendly: boolean;
  title: string;
  title_expire_time: number;
  card_changeable: boolean;
}

export interface GetForwardMsgResult {
  messages: Array<{
    content: OneBotSegment[];
    sender: { user_id: number; nickname: string };
    time: number;
  }>;
}

export interface SendMsgResult {
  message_id: number;
}

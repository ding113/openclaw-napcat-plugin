import type { OneBotSegment, SendMsgResult, GetLoginInfoResult } from "./onebot-types.js";
import type { NapcatSendResult } from "./types.js";

/** Structural client interface — accepts OneBotClient or any compatible mock. */
export interface ApiClient {
  callApi<T>(action: string, params: Record<string, unknown>): Promise<T>;
}

export async function sendPrivateMsg(
  client: ApiClient,
  userId: number,
  segments: OneBotSegment[],
): Promise<NapcatSendResult> {
  const res = await client.callApi<SendMsgResult>("send_private_msg", {
    user_id: userId,
    message: segments,
  });
  return { messageId: res.message_id };
}

export async function sendGroupMsg(
  client: ApiClient,
  groupId: number,
  segments: OneBotSegment[],
): Promise<NapcatSendResult> {
  const res = await client.callApi<SendMsgResult>("send_group_msg", {
    group_id: groupId,
    message: segments,
  });
  return { messageId: res.message_id };
}

export async function sendMsg(
  client: ApiClient,
  params: { messageType: "private" | "group"; targetId: number; segments: OneBotSegment[] },
): Promise<NapcatSendResult> {
  return params.messageType === "private"
    ? sendPrivateMsg(client, params.targetId, params.segments)
    : sendGroupMsg(client, params.targetId, params.segments);
}

export async function deleteMsg(client: ApiClient, messageId: number): Promise<void> {
  await client.callApi("delete_msg", { message_id: messageId });
}

export async function getMsg(client: ApiClient, messageId: number): Promise<unknown> {
  return client.callApi("get_msg", { message_id: messageId });
}

export async function sendPoke(client: ApiClient, groupId: number, userId: number): Promise<void> {
  await client.callApi("group_poke", { group_id: groupId, user_id: userId });
}

export async function getLoginInfo(client: ApiClient): Promise<GetLoginInfoResult> {
  return client.callApi<GetLoginInfoResult>("get_login_info", {});
}

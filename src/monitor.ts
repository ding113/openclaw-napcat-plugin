import { OneBotClient } from "./onebot-client.js";
import { handleOneBotEvent } from "./bot.js";
import { handleNoticeEvent } from "./events.js";
import { getLoginInfo } from "./send.js";
import { MessageDedup } from "./dedup.js";
import { KeywordMatcher } from "./keyword.js";
import { MessageThrottle } from "./throttle.js";
import { GroupMemberCache } from "./context.js";
import type { NapcatMessageContext, ResolvedNapcatAccount } from "./types.js";
import type { OneBotEvent } from "./onebot-types.js";

export interface MonitorDeps {
  log: (...args: unknown[]) => void;
  onMessage: (ctx: NapcatMessageContext) => void;
}

export interface MonitorHandle {
  client: OneBotClient;
  dedup: MessageDedup;
  throttle: MessageThrottle;
  memberCache: GroupMemberCache;
  stop: () => Promise<void>;
}

export async function startMonitor(
  account: ResolvedNapcatAccount,
  deps: MonitorDeps,
  signal?: AbortSignal,
): Promise<MonitorHandle> {
  const { config } = account;

  const ac = new AbortController();
  if (signal) {
    signal.addEventListener("abort", () => ac.abort(), { once: true });
  }

  const client = new OneBotClient({
    reconnect: config.reconnect,
    log: deps.log,
    signal: ac.signal,
  });

  const dedup = new MessageDedup();
  const keywordMatcher = new KeywordMatcher(config.keywordTriggers, deps.log);
  const throttle = new MessageThrottle(config.throttle);
  const memberCache = new GroupMemberCache();

  let selfId = 0;

  client.onEvent((event: OneBotEvent) => {
    if (event.post_type === "message") {
      handleOneBotEvent(event, {
        selfId,
        config,
        dedup,
        keywordMatcher,
        log: deps.log,
        onMessage: deps.onMessage,
      });
    } else if (event.post_type === "notice") {
      handleNoticeEvent(event, {
        selfId,
        log: deps.log,
        client,
      });
    }
  });

  await client.connect(config.wsUrl, config.token);

  try {
    const loginInfo = await getLoginInfo(client);
    selfId = loginInfo.user_id;
    deps.log(`Logged in as ${loginInfo.nickname} (${loginInfo.user_id})`);
  } catch {
    if (config.selfId) {
      selfId = Number(config.selfId);
      deps.log(`getLoginInfo failed, using configured selfId: ${selfId}`);
    } else {
      deps.log("getLoginInfo failed and no selfId configured");
    }
  }

  const stop = async () => {
    ac.abort();
    await client.disconnect();
    dedup.destroy();
    throttle.destroy();
    memberCache.clear();
  };

  return { client, dedup, throttle, memberCache, stop };
}

export async function stopMonitor(handle: MonitorHandle): Promise<void> {
  await handle.client.disconnect();
  handle.dedup.destroy();
  handle.throttle.destroy();
  handle.memberCache.clear();
}

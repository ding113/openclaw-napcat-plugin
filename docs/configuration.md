# 配置参考

本文档列出 `channels.napcat` 下所有可用配置项，基于 Zod schema 定义。

## 配置项一览

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| `enabled` | `boolean` | `true` | 启用/禁用插件 |
| `wsUrl` | `string` | `ws://127.0.0.1:3001` | NapCat WebSocket 地址 |
| `token` | `string` | - | OneBot Access Token |
| `selfId` | `string` | - | 机器人 QQ 号（自动检测，通常无需手动设置） |
| `allowGroups` | `string[]` | `[]` | 允许响应的群号列表（空 = 所有群） |
| `allowUsers` | `string[]` | `[]` | 允许私聊的用户 QQ 号列表（空 = 所有用户） |
| `adminUsers` | `string[]` | `[]` | 管理员 QQ 号列表 |
| `requireMention` | `boolean` | `true` | 群聊中是否需要 @机器人 才触发 |
| `keywordTriggers` | `array` | `[]` | 关键词触发规则（正则匹配） |
| `throttle.debounceMs` | `number` | `3000` | 消息合并窗口（毫秒） |
| `throttle.maxQueueSize` | `number` | `10` | 队列满时强制刷新的消息数 |
| `reconnect.maxRetries` | `number` | `-1` | 最大重连次数（-1 = 无限） |
| `reconnect.baseDelayMs` | `number` | `1000` | 初始重连延迟（毫秒） |
| `reconnect.maxDelayMs` | `number` | `60000` | 最大重连延迟（毫秒） |
| `maxForwardDepth` | `number` | `10` | 合并转发消息最大嵌套深度 |
| `historyLimit` | `number` | `20` | 群聊历史上下文条数 |

## 配置示例

### 最小配置

只需指定 WebSocket 地址即可运行：

```yaml
channels:
  napcat:
    wsUrl: ws://127.0.0.1:3001
```

### 完整配置

```yaml
channels:
  napcat:
    enabled: true
    wsUrl: ws://127.0.0.1:3001
    token: your-secret-token
    selfId: "1234567890"

    # 访问控制
    allowGroups:
      - "111111111"
      - "222222222"
    allowUsers:
      - "333333333"
    adminUsers:
      - "444444444"

    # 触发方式
    requireMention: true
    keywordTriggers:
      - pattern: "^/ask\\s+"
        flags: "i"
      - pattern: "帮我|请问|怎么"
        flags: ""

    # 消息节流
    throttle:
      debounceMs: 3000
      maxQueueSize: 10

    # 重连策略
    reconnect:
      maxRetries: -1
      baseDelayMs: 1000
      maxDelayMs: 60000

    # 消息处理
    maxForwardDepth: 10
    historyLimit: 20
```

## 详细说明

### keywordTriggers

关键词触发允许机器人在群聊中无需 @也能响应匹配的消息。每条规则包含：

- `pattern` - 正则表达式字符串（不含 `/` 分隔符）
- `flags` - 正则标志，默认 `"i"`（不区分大小写）

示例：

```yaml
keywordTriggers:
  # 匹配以 /ask 开头的命令
  - pattern: "^/ask\\s+"
    flags: "i"

  # 匹配包含特定关键词的消息
  - pattern: "帮我|请问|怎么办"
    flags: ""

  # 匹配英文命令（不区分大小写）
  - pattern: "^!(help|status|info)$"
    flags: "i"
```

### throttle

消息节流用于合并短时间内连续发送的多条消息，避免对 AI 产生过多请求。

- `debounceMs` - 收到消息后等待的时间窗口。在窗口内收到的新消息会重置计时器并合并处理
- `maxQueueSize` - 队列中积累的消息数达到此值时，立即触发处理而不再等待

### reconnect

WebSocket 断线重连采用指数退避策略。

- `maxRetries: -1` 表示无限重试
- 实际延迟 = `min(baseDelayMs * 2^attempt, maxDelayMs)`
- 例如 baseDelayMs=1000, maxDelayMs=60000 时：1s, 2s, 4s, 8s, 16s, 32s, 60s, 60s, ...

### allowGroups / allowUsers

空数组表示不做限制（允许所有）。设置后仅响应列表中的群/用户。

```yaml
# 仅允许两个群
allowGroups:
  - "123456789"
  - "987654321"

# 允许所有群（默认）
allowGroups: []
```

### adminUsers

管理员用户拥有更高权限，不受 `allowUsers` 限制。

```yaml
adminUsers:
  - "100000000"
```

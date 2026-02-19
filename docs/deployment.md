# 部署指南

## 前置条件

- Docker >= 24.0
- Docker Compose >= 2.20
- 一个可用的 QQ 账号（用于机器人登录）

## 快速开始

### 1. 克隆项目

```bash
git clone https://github.com/openclaw/openclaw-napcat-plugin.git
cd openclaw-napcat-plugin
```

### 2. 配置环境

编辑 `docker-compose.yml`，填写以下字段：

```yaml
services:
  napcat:
    environment:
      - ACCOUNT=123456789  # 替换为你的 QQ 号

  openclaw:
    environment:
      - NAPCAT_WS_URL=ws://napcat:3001
      - NAPCAT_TOKEN=your-secret-token  # 可选，建议设置
```

### 3. 启动服务

```bash
docker compose up -d
```

首次启动后，访问 `http://localhost:6099` 打开 NapCat Web UI 完成 QQ 登录。

## NapCat 配置

NapCat 是基于 NTQQ 的 OneBot 11 协议实现。本插件通过 WebSocket 与 NapCat 通信。

### WebSocket 服务端配置

在 NapCat Web UI 中确认以下设置：

| 配置项 | 推荐值 | 说明 |
|--------|--------|------|
| 启用 WebSocket 服务 | `true` | 必须开启 |
| WS 监听端口 | `3001` | 与 docker-compose.yml 中 WS_PORT 一致 |
| Access Token | 自定义字符串 | 可选，建议设置以增强安全性 |
| 心跳间隔 | `30000` (ms) | 默认即可，用于保持连接活跃 |

### 注意事项

- NapCat 容器首次启动需要扫码登录
- 登录状态会持久化到 `napcat-data` 卷中
- 如果 QQ 账号被风控，需要在常用设备上先登录一次

更多信息参考 NapCat 官方文档：https://napneko.github.io/

## OpenClaw 插件配置

### 安装插件

```bash
openclaw plugins install @openclaw/napcat
```

### 配置 channels.napcat

在 OpenClaw 配置文件中添加：

```yaml
channels:
  napcat:
    enabled: true
    wsUrl: ws://127.0.0.1:3001
    token: your-secret-token
    requireMention: true
    allowGroups:
      - "123456789"
    allowUsers:
      - "987654321"
```

关键配置项：

- `wsUrl` - NapCat WebSocket 地址，Docker 环境下使用 `ws://napcat:3001`
- `token` - 与 NapCat 配置的 Access Token 保持一致
- `allowGroups` - 允许响应的群号列表，空数组表示允许所有群
- `requireMention` - 群聊中是否需要 @机器人 才触发回复

完整配置项说明见 [configuration.md](./configuration.md)。

## 故障排查

### 连接被拒绝 (Connection Refused)

- 确认 NapCat 已启用 WebSocket 服务端
- 确认端口配置一致（默认 3001）
- Docker 环境下使用服务名 `napcat` 而非 `127.0.0.1`
- 检查 NapCat 容器是否正常运行：`docker compose logs napcat`

### 认证失败 (Authentication Failed)

- 确认 OpenClaw 配置的 `token` 与 NapCat 的 Access Token 完全一致
- Token 区分大小写
- 如果 NapCat 未设置 Token，OpenClaw 侧也不要设置

### 机器人不响应消息

- 检查 `allowGroups` 是否包含目标群号（空数组 = 允许所有群）
- 检查 `allowUsers` 是否包含目标用户 QQ 号（空数组 = 允许所有用户）
- 如果 `requireMention: true`，群聊中需要 @机器人
- 确认 `enabled: true`

### 重连循环 (Reconnection Loop)

- 确认 NapCat 服务正在运行且可访问
- 检查网络连通性：`docker compose exec openclaw ping napcat`
- 查看 OpenClaw 日志：`docker compose logs openclaw`
- 调整重连参数：增大 `reconnect.baseDelayMs` 和 `reconnect.maxDelayMs`

### 查看日志

```bash
# 查看所有服务日志
docker compose logs -f

# 仅查看 OpenClaw 日志
docker compose logs -f openclaw

# 仅查看 NapCat 日志
docker compose logs -f napcat
```

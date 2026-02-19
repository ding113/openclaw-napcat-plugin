# @openclaw/napcat

OpenClaw 的 NapCat QQ 频道插件，通过 OneBot 11 WebSocket 协议连接 QQ。

> **WARNING**: 使用本插件可能导致个人的 QQ 号被风控或封禁，一切后果由使用者自行承担。本插件仅供学习参考使用。

## 功能

- 基于 NapCat 的 OneBot 11 WebSocket 协议接入 QQ
- 支持群聊和私聊
- @机器人 触发 / 关键词正则触发
- 群聊历史上下文管理
- 合并转发消息解析（支持嵌套）
- 图片等媒体消息收发
- 消息节流与合并（debounce + 队列）
- 断线自动重连（指数退避）
- 群/用户白名单访问控制
- 管理员权限体系

## 快速开始

### 安装

```bash
openclaw plugins install @openclaw/napcat
```

### 配置

在 OpenClaw 配置文件中添加：

```yaml
channels:
  napcat:
    wsUrl: ws://127.0.0.1:3001
    token: your-secret-token  # 可选
    allowGroups:
      - "123456789"
```

确保 NapCat 已启动并开启了 WebSocket 服务端。

## 文档

- [部署指南](docs/deployment.md) - Docker 部署、NapCat 配置、故障排查
- [配置参考](docs/configuration.md) - 所有配置项详细说明与示例

## 开发

```bash
# 安装依赖
pnpm install

# 运行测试
pnpm test

# 类型检查
pnpm typecheck

# 构建
pnpm build
```

## Docker 部署

```bash
# 编辑 docker-compose.yml 填写 QQ 号和 Token
docker compose up -d
```

详见 [部署指南](docs/deployment.md)。

## 许可证

MIT

export function buildNapcatAgentPrompt(): string {
  return `你正在 QQ 聊天环境中与用户对话。请注意以下要点：
- 使用自然、口语化的中文回复，避免使用 Markdown 格式（如标题、列表、粗体等）
- 回复要简短精炼，像正常聊天一样
- 可以适当使用 QQ 表情
- 不要使用代码块，除非用户明确要求看代码
- 群聊中注意上下文，可能有多人在对话`;
}

export function messageToolHints(): string[] {
  return [
    `发送消息目标格式：`,
    `- 群聊: group:群号 (例: group:123456789)`,
    `- 私聊: user:QQ号 (例: user:987654321)`,
    `回复格式: 纯文本，避免 Markdown 格式。`,
  ];
}

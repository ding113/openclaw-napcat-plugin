import { z } from "zod";

export const NapcatConfigSchema = z.object({
  enabled: z.boolean().default(true),
  wsUrl: z.string().url().default("ws://127.0.0.1:3001"),
  token: z.string().optional(),
  selfId: z.string().optional(),
  allowGroups: z.array(z.string()).default([]),
  allowUsers: z.array(z.string()).default([]),
  adminUsers: z.array(z.string()).default([]),
  requireMention: z.boolean().default(true),
  keywordTriggers: z
    .array(
      z.object({
        pattern: z.string().min(1),
        flags: z.string().default("i"),
      })
    )
    .default([]),
  throttle: z
    .object({
      debounceMs: z.number().int().min(0).default(3000),
      maxQueueSize: z.number().int().min(1).default(10),
    })
    .default({}),
  reconnect: z
    .object({
      maxRetries: z.number().int().min(-1).default(-1),
      baseDelayMs: z.number().int().min(100).default(1000),
      maxDelayMs: z.number().int().min(1000).default(60000),
    })
    .default({}),
  maxForwardDepth: z.number().int().min(1).max(20).default(10),
  historyLimit: z.number().int().min(1).max(100).default(20),
});

export type NapcatConfig = z.infer<typeof NapcatConfigSchema>;

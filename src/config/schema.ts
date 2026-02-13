import { z } from "zod";

export const ProviderConfigSchema = z.object({
  apiKey: z.string().optional(),
  baseURL: z.string().optional(),
});

export const OpenReportConfigSchema = z.object({
  defaultProvider: z.string().default("claude-code"),
  defaultModel: z.string().default("sonnet"),
  providers: z
    .record(z.string(), ProviderConfigSchema)
    .default({}),
  output: z
    .object({
      directory: z.string().default(".openreport/reports"),
      format: z.enum(["markdown", "json"]).default("markdown"),
      includeMetadata: z.boolean().default(true),
    })
    .default(() => ({
      directory: ".openreport/reports",
      format: "markdown" as const,
      includeMetadata: true,
    })),
  agents: z
    .object({
      maxConcurrency: z.number().min(1).max(10).default(3),
      maxStepsOverride: z.record(z.string(), z.number()).default({}),
      temperature: z.number().min(0).max(1).default(0.3),
      maxTokens: z.number().default(8192),
    })
    .default(() => ({
      maxConcurrency: 3,
      maxStepsOverride: {} as Record<string, number>,
      temperature: 0.3,
      maxTokens: 8192,
    })),
  modelTokenLimits: z.record(z.string(), z.number()).default({}).optional(),
  scan: z
    .object({
      exclude: z.array(z.string()).default([]),
      maxFileSize: z.number().default(50000),
      maxDepth: z.number().default(10),
    })
    .default(() => ({
      exclude: [] as string[],
      maxFileSize: 50000,
      maxDepth: 10,
    })),
  ui: z
    .object({
      theme: z.enum(["auto", "dark", "light"]).default("auto"),
      showTokenCount: z.boolean().default(true),
      streamOutput: z.boolean().default(true),
    })
    .default(() => ({
      theme: "auto" as const,
      showTokenCount: true,
      streamOutput: true,
    })),
  features: z
    .object({
      todoList: z.boolean().default(false),
    })
    .default(() => ({
      todoList: false,
    })),
});

export type OpenReportConfig = z.infer<typeof OpenReportConfigSchema>;

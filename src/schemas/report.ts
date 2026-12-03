import { z } from "zod";
import { FindingSchema } from "./findings.js";

export { FindingSchema } from "./findings.js";

export const SubReportSchema = z.object({
  agentId: z.string(),
  agentName: z.string(),
  title: z.string(),
  summary: z.string(),
  sections: z.array(
    z.object({
      heading: z.string(),
      content: z.string(),
    }),
  ),
  findings: z.array(FindingSchema),
  metadata: z
    .object({
      filesAnalyzed: z.number().default(0),
      tokensUsed: z
        .object({ input: z.number(), output: z.number() })
        .default({ input: 0, output: 0 }),
      duration: z.number().default(0),
    })
    .default(() => ({
      filesAnalyzed: 0,
      tokensUsed: { input: 0, output: 0 },
      duration: 0,
    })),
});

export const FindingSummarySchema = z.object({
  critical: z.number().default(0),
  warning: z.number().default(0),
  info: z.number().default(0),
  suggestion: z.number().default(0),
});

export const ReportMetadataSchema = z.object({
  id: z.string(),
  type: z.string(),
  projectName: z.string(),
  projectPath: z.string(),
  createdAt: z.string(),
  duration: z.number(),
  model: z.string(),
  tokens: z.object({ input: z.number(), output: z.number() }),
  agentStatuses: z.array(
    z.object({
      agentId: z.string(),
      status: z.enum(["completed", "failed", "skipped"]),
      duration: z.number().optional(),
    }),
  ),
  grade: z.string().optional(),
  sections: z.array(z.string()),
});

export const FullReportSchema = z.object({
  metadata: ReportMetadataSchema,
  executiveSummary: z.string(),
  findingSummary: FindingSummarySchema,
  subReports: z.array(SubReportSchema),
  allFindings: z.array(FindingSchema).optional(),
  markdownContent: z.string(),
});

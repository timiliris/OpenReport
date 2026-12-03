import { z } from "zod";

// ── Normalization functions ─────────────────────────────────────────────

export function normalizeSeverity(s: string): "critical" | "warning" | "info" | "suggestion" {
  const lower = s.toLowerCase().trim();
  if (["critical", "error", "high", "severe"].includes(lower)) return "critical";
  if (["warning", "warn", "medium", "moderate"].includes(lower)) return "warning";
  if (["info", "information", "low", "note"].includes(lower)) return "info";
  if (["suggestion", "hint", "improvement", "enhancement"].includes(lower)) return "suggestion";
  return "info";
}

export function normalizeEffort(s: string): "low" | "medium" | "high" {
  const lower = s.toLowerCase().trim();
  if (["low", "easy", "trivial", "simple"].includes(lower)) return "low";
  if (["high", "hard", "complex", "difficult"].includes(lower)) return "high";
  return "medium";
}

// Accept any string for category — AI agents produce varied labels
export const CategorySchema = z.string();

export const FindingSchema = z.object({
  id: z.string(),
  severity: z.string().transform(normalizeSeverity),
  category: CategorySchema,
  title: z.string(),
  description: z.string(),
  files: z.array(z.string()).default([]),
  recommendation: z.string().default(""),
  effort: z.string().transform(normalizeEffort).default("medium"),
  codeSnippet: z.string().optional(),
});

export const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  warning: 1,
  info: 2,
  suggestion: 3,
};

export const SEVERITY_EMOJI: Record<string, string> = {
  critical: "\u{1F534}",
  warning: "\u{1F7E0}",
  info: "\u{1F535}",
  suggestion: "\u{1F4A1}",
};

export type Severity = "critical" | "warning" | "info" | "suggestion";
export type Effort = "low" | "medium" | "high";
export type Category = z.infer<typeof CategorySchema>;
export type Finding = z.infer<typeof FindingSchema>;

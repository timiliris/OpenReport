import { ExtractionError } from "../errors.js";
import {
  normalizeEffort as normalizeEffortStr,
  normalizeSeverity as normalizeSeverityStr,
} from "../schemas/findings.js";
import { SubReportSchema } from "../schemas/report.js";
import type { AgentId, SubReport } from "../types/index.js";
import { debugLog } from "../utils/debug.js";

interface RawSection {
  heading?: string;
  content?: string;
  [key: string]: unknown;
}

interface RawFinding {
  id?: string;
  severity?: string;
  category?: string;
  title?: string;
  description?: string;
  files?: string[];
  recommendation?: string;
  effort?: string;
  codeSnippet?: string;
  [key: string]: unknown;
}

// ── Value normalization (delegates to canonical functions in findings.ts) ──

export function normalizeSeverity(value: unknown): "critical" | "warning" | "info" | "suggestion" {
  return normalizeSeverityStr(String(value || "info"));
}

export function normalizeEffort(value: unknown): "low" | "medium" | "high" {
  return normalizeEffortStr(String(value || "medium"));
}

// ── JSON extraction from agent output ───────────────────────────────────

export function extractJsonFromText(text: string): string | null {
  // Strategy 1: Find the LAST <report>...</report> block (greedy from end)
  const lastOpen = text.lastIndexOf("<report>");
  const lastClose = text.lastIndexOf("</report>");
  if (lastOpen >= 0 && lastClose > lastOpen) {
    let json = text.substring(lastOpen + "<report>".length, lastClose).trim();
    // Strip code block markers if agent wrapped JSON in ```json ... ```
    json = json
      .replace(/^```(?:json)?\s*\n?/, "")
      .replace(/\n?```\s*$/, "")
      .trim();
    return json;
  }

  // Strategy 2: Find a JSON object containing "sections" key
  const jsonMatch = text.match(/\{[\s\S]*"sections"\s*:\s*\[[\s\S]*\][\s\S]*\}/);
  if (jsonMatch) {
    return jsonMatch[0];
  }

  return null;
}

// ── Sub-report extraction with multi-fallback ───────────────────────────

export function extractSubReport(
  agentId: AgentId,
  agentName: string,
  text: string,
  filesAnalyzed: number,
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    promptTokens?: number;
    completionTokens?: number;
  },
): SubReport {
  const makeMeta = () => ({
    filesAnalyzed,
    tokensUsed: {
      input: usage?.inputTokens || usage?.promptTokens || 0,
      output: usage?.outputTokens || usage?.completionTokens || 0,
    },
    duration: 0,
  });

  const jsonStr = extractJsonFromText(text);

  if (jsonStr) {
    // Try strict Zod parse first
    try {
      const parsed = JSON.parse(jsonStr);
      return SubReportSchema.parse({
        ...parsed,
        agentId,
        agentName,
        metadata: makeMeta(),
      });
    } catch (e) {
      debugLog(
        "pipeline:strictParse",
        new ExtractionError(
          `Strict parse failed for agent ${agentId}: ${e instanceof Error ? e.message : String(e)}`,
        ),
      );
    }

    // Try lenient manual parse
    try {
      const parsed = JSON.parse(jsonStr);
      const sections = Array.isArray(parsed.sections)
        ? parsed.sections
            .filter(
              (s: RawSection) =>
                s && typeof s.heading === "string" && typeof s.content === "string",
            )
            .map((s: RawSection) => ({ heading: String(s.heading), content: String(s.content) }))
        : [];
      const findings = Array.isArray(parsed.findings)
        ? parsed.findings
            .filter((f: RawFinding) => f && typeof f.title === "string")
            .map((f: RawFinding) => ({
              id: String(f.id || `${agentId}-${Math.random().toString(36).slice(2, 6)}`),
              severity: normalizeSeverity(f.severity),
              category: String(f.category || "general"),
              title: String(f.title),
              description: String(f.description || ""),
              files: Array.isArray(f.files) ? f.files.map(String) : [],
              recommendation: String(f.recommendation || ""),
              effort: normalizeEffort(f.effort),
              ...(f.codeSnippet ? { codeSnippet: String(f.codeSnippet) } : {}),
            }))
        : [];

      return {
        agentId,
        agentName,
        title: String(parsed.title || agentName),
        summary: String(parsed.summary || "Analysis completed"),
        sections:
          sections.length > 0
            ? sections
            : [{ heading: "Analysis", content: String(parsed.summary || "Analysis completed") }],
        findings,
        metadata: makeMeta(),
      };
    } catch (e) {
      debugLog(
        "pipeline:lenientParse",
        new ExtractionError(
          `Lenient parse failed for agent ${agentId}: ${e instanceof Error ? e.message : String(e)}`,
        ),
      );
    }
  } else {
    // No <report> block found in output, falling through to fallback
  }

  // Fallback: strip the <report> JSON from content so it doesn't render as text
  const cleanText = text.replace(/<report>[\s\S]*?<\/report>/g, "").trim();

  return {
    agentId,
    agentName,
    title: agentName,
    summary: "Analysis completed",
    sections: [{ heading: "Analysis", content: cleanText || "No structured output was produced." }],
    findings: [],
    metadata: makeMeta(),
  };
}

import crypto from "crypto";
import type { SubReport, FullReport, ReportMetadata, Finding } from "../types/index.js";
import type { AgentStatus } from "../types/index.js";
import { SEVERITY_ORDER, SEVERITY_EMOJI } from "../schemas/findings.js";

export function countFindings(findings: Finding[]) {
  const summary = { critical: 0, warning: 0, info: 0, suggestion: 0 };
  for (const f of findings) {
    if (f.severity in summary) {
      summary[f.severity as keyof typeof summary]++;
    }
  }
  return summary;
}

function calculateGrade(
  summary: { critical: number; warning: number; info: number; suggestion: number },
  agentCount: number,
): string {
  // Critical findings are absolute deal-breakers
  if (summary.critical >= 5) return "F";
  if (summary.critical >= 3) return "D";
  if (summary.critical >= 1) return "C";

  // Normalize warnings by the number of analysis agents to account for project scope
  const normalizedWarnings = agentCount > 0
    ? summary.warning / agentCount
    : summary.warning;

  if (normalizedWarnings >= 3) return "C";
  if (normalizedWarnings >= 1.5) return "B-";
  if (normalizedWarnings >= 0.8) return "B";
  if (normalizedWarnings >= 0.3) return "B+";
  return "A";
}

function generateFindingSummaryTable(summary: {
  critical: number;
  warning: number;
  info: number;
  suggestion: number;
}): string {
  return `| Severity | Count |
|----------|-------|
| Critical | ${summary.critical} |
| Warning | ${summary.warning} |
| Info | ${summary.info} |
| Suggestion | ${summary.suggestion} |
| **Total** | **${summary.critical + summary.warning + summary.info + summary.suggestion}** |`;
}

function generateTableOfContents(subReports: SubReport[]): string {
  let toc = "## Table of Contents\n\n";
  toc += "1. [Executive Summary](#executive-summary)\n";
  toc += "2. [Finding Summary](#finding-summary)\n";

  subReports.forEach((report, idx) => {
    const anchor = report.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    toc += `${idx + 3}. [${report.title}](#${anchor})\n`;
  });

  toc += `${subReports.length + 3}. [All Findings by Severity](#all-findings-by-severity)\n`;
  return toc;
}

function generateFindingsAppendix(allFindings: Finding[]): string {
  const sorted = [...allFindings].sort((a, b) => {
    return (SEVERITY_ORDER[a.severity] ?? 4) - (SEVERITY_ORDER[b.severity] ?? 4);
  });

  let md = "## All Findings by Severity\n\n";

  for (const finding of sorted) {
    const emoji = SEVERITY_EMOJI[finding.severity] || "";
    md += `### ${emoji} [${finding.severity.toUpperCase()}] ${finding.title}\n\n`;
    md += `${finding.description}\n\n`;
    if (finding.files.length > 0) {
      md += `**Files:** ${finding.files.join(", ")}\n\n`;
    }
    if (finding.codeSnippet) {
      md += `\`\`\`\n${finding.codeSnippet}\n\`\`\`\n\n`;
    }
    md += `**Recommendation:** ${finding.recommendation}\n\n`;
    md += `**Effort:** ${finding.effort}\n\n---\n\n`;
  }

  return md;
}

export interface CombineOptions {
  projectName: string;
  projectPath: string;
  reportType: string;
  model: string;
  executiveSummary: string;
  subReports: SubReport[];
  agentStatuses: AgentStatus[];
  startedAt: Date;
  totalTokens: { input: number; output: number };
}

export function combineReport(options: CombineOptions): FullReport {
  const {
    projectName,
    projectPath,
    reportType,
    model,
    executiveSummary,
    subReports,
    agentStatuses,
    startedAt,
    totalTokens,
  } = options;

  const allFindings = subReports.flatMap((r) => r.findings);
  const findingSummary = countFindings(allFindings);
  const grade = calculateGrade(findingSummary, subReports.length);
  const duration = Date.now() - startedAt.getTime();
  const id = `rpt_${crypto.randomUUID().replace(/-/g, "").slice(0, 8)}`;

  // Build markdown content using array for efficient string building
  const parts: string[] = [];
  parts.push(`# ${projectName} - ${reportType}\n\n`);
  parts.push(`> Generated on ${new Date().toISOString().split("T")[0]} using ${model}\n\n`);
  parts.push(`**Grade: ${grade}**\n\n`);
  parts.push("---\n\n");

  // Finding summary
  parts.push("## Finding Summary\n\n");
  parts.push(generateFindingSummaryTable(findingSummary));
  parts.push("\n\n");

  // Executive summary
  parts.push("## Executive Summary\n\n");
  parts.push(executiveSummary);
  parts.push("\n\n---\n\n");

  // Table of contents
  parts.push(generateTableOfContents(subReports));
  parts.push("\n---\n\n");

  // Sub-reports
  for (const report of subReports) {
    parts.push(`## ${report.title}\n\n`);
    parts.push(`*${report.summary}*\n\n`);

    for (const section of report.sections) {
      parts.push(`### ${section.heading}\n\n`);
      parts.push(section.content);
      parts.push("\n\n");
    }

    if (report.findings.length > 0) {
      parts.push(`### Findings (${report.findings.length})\n\n`);
      for (const finding of report.findings) {
        parts.push(`- ${SEVERITY_EMOJI[finding.severity] || ""} **[${finding.severity}]** ${finding.title}: ${finding.description}\n`);
      }
      parts.push("\n");
    }

    parts.push("---\n\n");
  }

  // Findings appendix
  if (allFindings.length > 0) {
    parts.push(generateFindingsAppendix(allFindings));
  }

  const md = parts.join("");

  const metadata: ReportMetadata = {
    id,
    type: reportType,
    projectName,
    projectPath,
    createdAt: new Date().toISOString(),
    duration,
    model,
    tokens: totalTokens,
    agentStatuses: agentStatuses.map((a) => ({
      agentId: a.agentId,
      status: a.status === "completed" ? "completed" : a.status === "skipped" ? "skipped" : "failed",
      duration: a.completedAt && a.startedAt
        ? a.completedAt.getTime() - a.startedAt.getTime()
        : undefined,
    })),
    grade,
    sections: subReports.map((r) => r.title),
  };

  return {
    metadata,
    executiveSummary,
    findingSummary,
    subReports,
    allFindings,
    markdownContent: md,
  };
}

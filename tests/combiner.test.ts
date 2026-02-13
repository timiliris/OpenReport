import { describe, test, expect } from "bun:test";
import { countFindings, combineReport } from "../src/pipeline/combiner.js";
import type { Finding, SubReport, AgentStatus } from "../src/types/index.js";

// ── Helper to create a Finding ──────────────────────────────────────────

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: "test-001",
    severity: "info",
    category: "general",
    title: "Test finding",
    description: "A test finding",
    files: [],
    recommendation: "No action needed",
    effort: "low",
    ...overrides,
  };
}

// ── countFindings ───────────────────────────────────────────────────────

describe("countFindings", () => {
  test("returns zeroes for an empty array", () => {
    const result = countFindings([]);
    expect(result).toEqual({ critical: 0, warning: 0, info: 0, suggestion: 0 });
  });

  test("counts a single critical finding", () => {
    const result = countFindings([makeFinding({ severity: "critical" })]);
    expect(result.critical).toBe(1);
    expect(result.warning).toBe(0);
  });

  test("counts mixed severities correctly", () => {
    const findings = [
      makeFinding({ severity: "critical" }),
      makeFinding({ severity: "critical" }),
      makeFinding({ severity: "warning" }),
      makeFinding({ severity: "info" }),
      makeFinding({ severity: "info" }),
      makeFinding({ severity: "info" }),
      makeFinding({ severity: "suggestion" }),
    ];
    const result = countFindings(findings);
    expect(result).toEqual({ critical: 2, warning: 1, info: 3, suggestion: 1 });
  });

  test("counts all findings as info when all are info", () => {
    const findings = [
      makeFinding({ severity: "info" }),
      makeFinding({ severity: "info" }),
    ];
    const result = countFindings(findings);
    expect(result.info).toBe(2);
    expect(result.critical).toBe(0);
    expect(result.warning).toBe(0);
    expect(result.suggestion).toBe(0);
  });
});

// ── combineReport ───────────────────────────────────────────────────────

describe("combineReport", () => {
  function makeSubReport(overrides: Partial<SubReport> = {}): SubReport {
    return {
      agentId: "code-quality-reviewer" as const,
      agentName: "Code Quality",
      title: "Code Quality Review",
      summary: "Code quality is acceptable",
      sections: [{ heading: "Overview", content: "The code is clean." }],
      findings: [],
      metadata: { filesAnalyzed: 5, tokensUsed: { input: 100, output: 50 }, duration: 1000 },
      ...overrides,
    };
  }

  function makeAgentStatus(overrides: Partial<AgentStatus> = {}): AgentStatus {
    return {
      agentId: "code-quality-reviewer" as const,
      agentName: "Code Quality",
      status: "completed",
      ...overrides,
    };
  }

  test("produces a full report with grade A when no findings", () => {
    const result = combineReport({
      projectName: "test-project",
      projectPath: "/tmp/test",
      reportType: "full",
      model: "test-model",
      executiveSummary: "All good.",
      subReports: [makeSubReport()],
      agentStatuses: [makeAgentStatus()],
      startedAt: new Date(),
      totalTokens: { input: 100, output: 50 },
    });

    expect(result.metadata.grade).toBe("A");
    expect(result.markdownContent).toContain("**Grade: A**");
    expect(result.markdownContent).toContain("# test-project - full");
    expect(result.findingSummary).toEqual({ critical: 0, warning: 0, info: 0, suggestion: 0 });
  });

  test("produces grade C with 1 critical finding", () => {
    const subReport = makeSubReport({
      findings: [makeFinding({ severity: "critical" })],
    });
    const result = combineReport({
      projectName: "test-project",
      projectPath: "/tmp/test",
      reportType: "full",
      model: "test-model",
      executiveSummary: "Issues found.",
      subReports: [subReport],
      agentStatuses: [makeAgentStatus()],
      startedAt: new Date(),
      totalTokens: { input: 100, output: 50 },
    });

    expect(result.metadata.grade).toBe("C");
    expect(result.findingSummary.critical).toBe(1);
  });

  test("produces grade F with 5+ critical findings", () => {
    const findings = Array.from({ length: 5 }, (_, i) =>
      makeFinding({ id: `crit-${i}`, severity: "critical" })
    );
    const subReport = makeSubReport({ findings });
    const result = combineReport({
      projectName: "test-project",
      projectPath: "/tmp/test",
      reportType: "full",
      model: "test-model",
      executiveSummary: "Severe issues.",
      subReports: [subReport],
      agentStatuses: [makeAgentStatus()],
      startedAt: new Date(),
      totalTokens: { input: 100, output: 50 },
    });

    expect(result.metadata.grade).toBe("F");
  });

  test("includes executive summary in markdown", () => {
    const result = combineReport({
      projectName: "my-app",
      projectPath: "/tmp/my-app",
      reportType: "security",
      model: "gpt-4",
      executiveSummary: "This is the executive summary content.",
      subReports: [makeSubReport()],
      agentStatuses: [makeAgentStatus()],
      startedAt: new Date(),
      totalTokens: { input: 200, output: 100 },
    });

    expect(result.markdownContent).toContain("## Executive Summary");
    expect(result.markdownContent).toContain("This is the executive summary content.");
  });

  test("includes sub-report sections in markdown", () => {
    const subReport = makeSubReport({
      title: "Architecture Analysis",
      sections: [
        { heading: "Overview", content: "The architecture follows clean patterns." },
        { heading: "Concerns", content: "No major concerns found." },
      ],
    });
    const result = combineReport({
      projectName: "my-app",
      projectPath: "/tmp/my-app",
      reportType: "full",
      model: "gpt-4",
      executiveSummary: "Summary.",
      subReports: [subReport],
      agentStatuses: [makeAgentStatus()],
      startedAt: new Date(),
      totalTokens: { input: 200, output: 100 },
    });

    expect(result.markdownContent).toContain("## Architecture Analysis");
    expect(result.markdownContent).toContain("### Overview");
    expect(result.markdownContent).toContain("### Concerns");
  });

  test("metadata contains correct report ID prefix", () => {
    const result = combineReport({
      projectName: "test",
      projectPath: "/tmp",
      reportType: "full",
      model: "test",
      executiveSummary: "",
      subReports: [],
      agentStatuses: [],
      startedAt: new Date(),
      totalTokens: { input: 0, output: 0 },
    });

    expect(result.metadata.id).toMatch(/^rpt_/);
  });
});

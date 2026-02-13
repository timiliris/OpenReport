import { describe, test, expect, beforeEach, afterAll } from "bun:test";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { saveReport, loadReport, deleteReport } from "../src/storage/report-store.js";
import type { FullReport } from "../src/types/index.js";

// ── Helpers ──────────────────────────────────────────────────────────────

let tmpDir: string;

function makeMockReport(id = "rpt_test123"): FullReport {
  return {
    metadata: {
      id,
      type: "full-audit",
      projectName: "TestProject",
      projectPath: "/tmp/test-project",
      createdAt: "2025-01-15T12:00:00Z",
      duration: 45000,
      model: "sonnet",
      tokens: { input: 5000, output: 3000 },
      agentStatuses: [
        { agentId: "security-auditor", status: "completed", duration: 12000 },
      ],
      grade: "B",
      sections: ["Security Audit"],
    },
    executiveSummary: "Executive summary content.",
    findingSummary: { critical: 0, warning: 1, info: 2, suggestion: 0 },
    subReports: [
      {
        agentId: "security-auditor",
        agentName: "Security Auditor",
        title: "Security Audit",
        summary: "All good.",
        sections: [{ heading: "Overview", content: "No major issues." }],
        findings: [],
        metadata: { filesAnalyzed: 5, tokensUsed: { input: 2500, output: 1500 }, duration: 12000 },
      },
    ],
    markdownContent: "# Test Report\n\nThis is the markdown content.",
  };
}

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "openreport-store-test-"));
});

afterAll(() => {
  // Clean up all temp dirs (best-effort)
  try {
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  } catch { /* ignore */ }
});

// ── validateReportId ─────────────────────────────────────────────────────

describe("validateReportId (via saveReport/loadReport)", () => {
  test("accepts valid IDs like rpt_abc123", async () => {
    const report = makeMockReport("rpt_abc123");
    // Should not throw
    await saveReport(tmpDir, report);
    const loaded = await loadReport(tmpDir, "rpt_abc123");
    expect(loaded).toBe(report.markdownContent);
  });

  test("rejects path traversal: ../etc", async () => {
    await expect(loadReport(tmpDir, "../etc")).rejects.toThrow("Invalid report ID");
  });

  test("rejects path traversal: rpt/../../", async () => {
    await expect(loadReport(tmpDir, "rpt/../../")).rejects.toThrow("Invalid report ID");
  });

  test("rejects IDs with slashes", async () => {
    await expect(loadReport(tmpDir, "rpt/foo")).rejects.toThrow("Invalid report ID");
  });

  test("rejects IDs with dots", async () => {
    await expect(loadReport(tmpDir, "rpt.foo.bar")).rejects.toThrow("Invalid report ID");
  });
});

// ── saveReport ───────────────────────────────────────────────────────────

describe("saveReport", () => {
  test("creates .md, .html, and .meta.json files", async () => {
    const report = makeMockReport("rpt_save1");
    await saveReport(tmpDir, report);

    const reportsDir = path.join(tmpDir, ".openreport", "reports");
    expect(fs.existsSync(path.join(reportsDir, "rpt_save1.md"))).toBe(true);
    expect(fs.existsSync(path.join(reportsDir, "rpt_save1.html"))).toBe(true);
    expect(fs.existsSync(path.join(reportsDir, "rpt_save1.meta.json"))).toBe(true);
  });

  test("the .md file contains the markdown content", async () => {
    const report = makeMockReport("rpt_save2");
    await saveReport(tmpDir, report);

    const reportsDir = path.join(tmpDir, ".openreport", "reports");
    const mdContent = fs.readFileSync(path.join(reportsDir, "rpt_save2.md"), "utf-8");
    expect(mdContent).toBe(report.markdownContent);
  });

  test("the .html file contains valid HTML", async () => {
    const report = makeMockReport("rpt_save3");
    await saveReport(tmpDir, report);

    const reportsDir = path.join(tmpDir, ".openreport", "reports");
    const htmlContent = fs.readFileSync(path.join(reportsDir, "rpt_save3.html"), "utf-8");
    expect(htmlContent).toStartWith("<!DOCTYPE html>");
    expect(htmlContent).toContain("TestProject");
  });
});

// ── loadReport ───────────────────────────────────────────────────────────

describe("loadReport", () => {
  test("loads a previously saved report", async () => {
    const report = makeMockReport("rpt_load1");
    await saveReport(tmpDir, report);

    const content = await loadReport(tmpDir, "rpt_load1");
    expect(content).toBe(report.markdownContent);
  });

  test("returns null for non-existent report", async () => {
    const content = await loadReport(tmpDir, "rpt_nonexistent");
    expect(content).toBeNull();
  });
});

// ── deleteReport ─────────────────────────────────────────────────────────

describe("deleteReport", () => {
  test("removes .md, .html, and .meta.json files", async () => {
    const report = makeMockReport("rpt_delete1");
    await saveReport(tmpDir, report);

    const deleted = await deleteReport(tmpDir, "rpt_delete1");
    expect(deleted).toBe(true);

    const reportsDir = path.join(tmpDir, ".openreport", "reports");
    expect(fs.existsSync(path.join(reportsDir, "rpt_delete1.md"))).toBe(false);
    expect(fs.existsSync(path.join(reportsDir, "rpt_delete1.html"))).toBe(false);
    expect(fs.existsSync(path.join(reportsDir, "rpt_delete1.meta.json"))).toBe(false);
  });

  test("returns false for non-existent report", async () => {
    const deleted = await deleteReport(tmpDir, "rpt_nonexistent");
    expect(deleted).toBe(false);
  });
});

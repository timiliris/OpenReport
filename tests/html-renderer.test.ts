import { describe, test, expect } from "bun:test";
import { renderReportToHtml } from "../src/report/html-renderer.js";
import { esc, isSafeUrl } from "../src/report/md-to-html.js";
import type { FullReport } from "../src/types/index.js";

// ── Mock data ────────────────────────────────────────────────────────────

function makeMockReport(overrides: Partial<FullReport> = {}): FullReport {
  return {
    metadata: {
      id: "rpt_test123",
      type: "full-audit",
      projectName: "TestProject",
      projectPath: "/tmp/test-project",
      createdAt: "2025-01-15T12:00:00Z",
      duration: 45000,
      model: "sonnet",
      tokens: { input: 5000, output: 3000 },
      agentStatuses: [
        { agentId: "security-auditor", status: "completed", duration: 12000 },
        { agentId: "code-quality-reviewer", status: "completed", duration: 15000 },
      ],
      grade: "B",
      sections: ["Security Audit", "Code Quality"],
    },
    executiveSummary: "This is the executive summary of the project.",
    findingSummary: {
      critical: 1,
      warning: 2,
      info: 3,
      suggestion: 1,
    },
    subReports: [
      {
        agentId: "security-auditor",
        agentName: "Security Auditor",
        title: "Security Audit",
        summary: "Security analysis completed.",
        sections: [
          { heading: "Overview", content: "The project has some security concerns." },
        ],
        findings: [
          {
            id: "f1",
            severity: "critical",
            category: "security",
            title: "SQL Injection Risk",
            description: "Found raw SQL query construction.",
            files: ["src/db.ts"],
            recommendation: "Use parameterized queries.",
            effort: "medium",
          },
          {
            id: "f2",
            severity: "warning",
            category: "security",
            title: "Missing CORS headers",
            description: "No CORS configuration found.",
            files: ["src/server.ts"],
            recommendation: "Add proper CORS headers.",
            effort: "low",
          },
        ],
        metadata: { filesAnalyzed: 10, tokensUsed: { input: 2500, output: 1500 }, duration: 12000 },
      },
    ],
    markdownContent: "# Test Report\n\nContent here.",
    ...overrides,
  };
}

// ── renderReportToHtml ────────────────────────────────────────────────────

describe("renderReportToHtml", () => {
  test("produces valid HTML with DOCTYPE, head, and body", () => {
    const html = renderReportToHtml(makeMockReport());
    expect(html).toStartWith("<!DOCTYPE html>");
    expect(html).toContain("<head>");
    expect(html).toContain("</head>");
    expect(html).toContain("<body>");
    expect(html).toContain("</body>");
    expect(html).toContain("</html>");
  });

  test("contains the project name in title and header", () => {
    const html = renderReportToHtml(makeMockReport());
    expect(html).toContain("<title>TestProject - OpenReport</title>");
    expect(html).toContain("<h1>TestProject</h1>");
  });

  test("contains CSP meta tag with nonce", () => {
    const html = renderReportToHtml(makeMockReport());
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    // Extract nonce from CSP and verify it's also used in script tag
    const nonceMatch = html.match(/style-src 'nonce-([^']+)'/);
    expect(nonceMatch).not.toBeNull();
    const nonce = nonceMatch![1];
    expect(html).toContain(`script-src 'nonce-${nonce}'`);
    expect(html).toContain(`<script nonce="${nonce}">`);
  });

  test("contains all severity cards", () => {
    const html = renderReportToHtml(makeMockReport());
    expect(html).toContain('class="severity-card critical"');
    expect(html).toContain('class="severity-card warning"');
    expect(html).toContain('class="severity-card info"');
    expect(html).toContain('class="severity-card suggestion"');
    expect(html).toContain('class="severity-card total"');
  });

  test("contains severity counts from findingSummary", () => {
    const report = makeMockReport({
      findingSummary: { critical: 5, warning: 10, info: 3, suggestion: 7 },
    });
    const html = renderReportToHtml(report);
    // Check that the severity counts are present within their cards
    expect(html).toContain('>5</span>');
    expect(html).toContain('>10</span>');
    expect(html).toContain('>3</span>');
    expect(html).toContain('>7</span>');
    // Total = 5 + 10 + 3 + 7 = 25
    expect(html).toContain('>25</span>');
  });
});

// ── esc() XSS escaping ───────────────────────────────────────────────────

describe("esc", () => {
  test("escapes <script> tags", () => {
    const result = esc('<script>alert("xss")</script>');
    expect(result).not.toContain("<script>");
    expect(result).toContain("&lt;script&gt;");
  });

  test('escapes "onload= attribute injection', () => {
    const result = esc('"onload=alert(1)');
    expect(result).not.toContain('"onload=');
    expect(result).toContain("&quot;onload=");
  });

  test("escapes 'onclick= attribute injection", () => {
    const result = esc("'onclick=alert(1)");
    expect(result).not.toContain("'onclick=");
    expect(result).toContain("&#39;onclick=");
  });

  test("escapes & to &amp;", () => {
    const result = esc("foo & bar");
    expect(result).toBe("foo &amp; bar");
  });

  test("escapes angle brackets", () => {
    const result = esc("<div>test</div>");
    expect(result).toBe("&lt;div&gt;test&lt;/div&gt;");
  });

  test("handles empty string", () => {
    expect(esc("")).toBe("");
  });

  test("does not double-escape already safe text", () => {
    const result = esc("hello world 123");
    expect(result).toBe("hello world 123");
  });
});

// ── isSafeUrl ──────────────────────────────────────────────────────────

describe("isSafeUrl", () => {
  test("blocks javascript: URLs", () => {
    expect(isSafeUrl("javascript:alert(1)")).toBe(false);
  });

  test("blocks javascript: URLs with mixed case", () => {
    expect(isSafeUrl("JavaScript:alert(1)")).toBe(false);
  });

  test("allows http: URLs", () => {
    expect(isSafeUrl("http://example.com")).toBe(true);
  });

  test("allows https: URLs", () => {
    expect(isSafeUrl("https://example.com")).toBe(true);
  });

  test("allows mailto: URLs", () => {
    expect(isSafeUrl("mailto:test@example.com")).toBe(true);
  });

  test("allows relative URLs (no protocol)", () => {
    expect(isSafeUrl("/path/to/page")).toBe(true);
    expect(isSafeUrl("relative/path")).toBe(true);
  });

  test("blocks data: URLs", () => {
    expect(isSafeUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
  });

  test("blocks vbscript: URLs", () => {
    expect(isSafeUrl("vbscript:msgbox")).toBe(false);
  });
});

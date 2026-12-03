import { SEVERITY_ORDER } from "../schemas/findings.js";
import type { Finding, FullReport, SubReport } from "../types/index.js";
import { formatDuration, formatTokens } from "../utils/format.js";
import { getGradeHexColor } from "../utils/grade-colors.js";
import { getScript } from "./html-script.js";
import { getStyles } from "./html-styles.js";
import { esc, mdToHtml } from "./md-to-html.js";

export function renderReportToHtml(report: FullReport): string {
  const { metadata, executiveSummary, findingSummary, subReports } = report;
  const allFindings = report.allFindings ?? subReports.flatMap((r) => r.findings);
  const sortedFindings = [...allFindings].sort((a, b) => {
    return (SEVERITY_ORDER[a.severity] ?? 4) - (SEVERITY_ORDER[b.severity] ?? 4);
  });
  const totalFindings =
    findingSummary.critical +
    findingSummary.warning +
    findingSummary.info +
    findingSummary.suggestion;
  const totalTokens = metadata.tokens.input + metadata.tokens.output;
  const nonce = crypto.randomUUID();
  const gradeColor = getGradeHexColor(metadata.grade || "B");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'nonce-${nonce}'; img-src data:; base-uri 'none'; form-action 'none'">
<title>${esc(metadata.projectName)} - OpenReport</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&family=Geist+Mono:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style nonce="${nonce}">${getStyles()}
.grade-badge{--grade-color:${gradeColor}}.grade-glow{background:${gradeColor}}</style>
</head>
<body>
${renderSidebar(report, allFindings)}
<main>
  ${renderHeader(report, totalTokens)}
  ${renderFindingSummaryTable(findingSummary, totalFindings)}
  <section id="executive-summary">
    <h2><span class="section-index">01</span>Executive Summary</h2>
    <div class="summary-text">${mdToHtml(executiveSummary)}</div>
  </section>
  ${subReports.map((sr, idx) => (sr.agentId === "todo-generator" ? renderTodoReport(sr, idx + 2) : renderSubReport(sr, idx + 2))).join("\n")}
  ${sortedFindings.length > 0 ? renderFindingsAppendix(sortedFindings, subReports.length + 2) : ""}
</main>
<div class="scanline-overlay" aria-hidden="true"></div>
<script nonce="${nonce}">${getScript()}</script>
</body>
</html>`;
}

// -- Section renderers ────────────────────────────────────────────────────

function renderSidebar(report: FullReport, allFindings: Finding[]): string {
  const links = [
    { id: "executive-summary", label: "Executive Summary" },
    { id: "finding-summary", label: "Finding Summary" },
    ...report.subReports.map((sr) => ({
      id: slugify(sr.title),
      label: sr.title,
    })),
  ];
  if (allFindings.length > 0) {
    links.push({ id: "all-findings", label: "All Findings" });
  }

  return `<nav class="sidebar" id="sidebar">
  <div class="sidebar-header">
    <span class="brand"><span class="brand-bracket">[</span>OPEN<span class="brand-accent">REPORT</span><span class="brand-bracket">]</span></span>
    <button class="theme-toggle" id="theme-btn" onclick="toggleTheme()" title="Toggle theme" aria-label="Toggle theme">
      <svg class="theme-icon theme-icon--dark" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.41 1.41M11.54 11.54l1.41 1.41M3.05 12.95l1.41-1.41M11.54 4.46l1.41-1.41" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="8" cy="8" r="3" stroke="currentColor" stroke-width="1.5"/></svg>
      <svg class="theme-icon theme-icon--light" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M14 9.68A6.5 6.5 0 0 1 6.32 2 6.5 6.5 0 1 0 14 9.68z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>
  </div>
  <div class="sidebar-project">
    <span class="sidebar-project-label">PROJECT</span>
    <span class="sidebar-project-name">${esc(report.metadata.projectName)}</span>
  </div>
  <div class="toc-label">NAVIGATION</div>
  <ul class="toc">
    ${links.map((l, idx) => `<li><a href="#${l.id}"><span class="toc-index">${String(idx + 1).padStart(2, "0")}</span>${esc(l.label)}</a></li>`).join("\n    ")}
  </ul>
  <div class="sidebar-footer">
    <div class="sidebar-footer-row">
      <span class="meta-label">MODEL</span>
      <span class="meta-value">${esc(report.metadata.model)}</span>
    </div>
    <div class="sidebar-footer-row">
      <span class="meta-label">DATE</span>
      <span class="meta-value">${new Date(report.metadata.createdAt).toLocaleDateString()}</span>
    </div>
  </div>
</nav>
<button class="menu-toggle" onclick="document.getElementById('sidebar').classList.toggle('open')" aria-label="Toggle navigation">
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
</button>`;
}

function renderHeader(report: FullReport, totalTokens: number): string {
  const { metadata } = report;

  return `<header>
  <div class="header-top">
    <div class="report-title">
      <h1>${esc(metadata.projectName)}</h1>
      <span class="report-type">${esc(metadata.type)}</span>
    </div>
    <div class="header-badges">
      <div class="grade-badge">
        <span class="grade-glow" aria-hidden="true"></span>
        <span class="grade-letter">${esc(metadata.grade || "\u2014")}</span>
        <span class="grade-label">GRADE</span>
      </div>
    </div>
  </div>
  <div class="header-meta">
    <div class="meta-chip">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M5 6h6M5 8.5h4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>
      <span>${esc(metadata.model)}</span>
    </div>
    <div class="meta-chip">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.5 2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span>${formatDuration(metadata.duration)}</span>
    </div>
    <div class="meta-chip">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M4 4h8v8H4z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M6 1v3M10 1v3M6 12v3M10 12v3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>
      <span>${formatTokens(totalTokens)} tokens</span>
    </div>
    <div class="meta-chip">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="2" y="3" width="12" height="10" rx="1.5" stroke="currentColor" stroke-width="1.5"/><path d="M2 6h12" stroke="currentColor" stroke-width="1.2"/><path d="M5.5 1.5v3M10.5 1.5v3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>
      <span>${new Date(metadata.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</span>
    </div>
  </div>
</header>`;
}

function renderFindingSummaryTable(
  summary: { critical: number; warning: number; info: number; suggestion: number },
  total: number,
): string {
  return `<section id="finding-summary">
  <h2><span class="section-index">00</span>Finding Summary</h2>
  <div class="severity-cards">
    <div class="severity-card critical">
      <div class="severity-card-inner">
        <span class="severity-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 2L2 18h16L10 2z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8v4M10 14.5v.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </span>
        <span class="severity-count">${summary.critical}</span>
        <span class="severity-label">Critical</span>
      </div>
    </div>
    <div class="severity-card warning">
      <div class="severity-card-inner">
        <span class="severity-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.5"/><path d="M10 6v5M10 13.5v.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </span>
        <span class="severity-count">${summary.warning}</span>
        <span class="severity-label">Warning</span>
      </div>
    </div>
    <div class="severity-card info">
      <div class="severity-card-inner">
        <span class="severity-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.5"/><path d="M10 9v5M10 6.5v.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </span>
        <span class="severity-count">${summary.info}</span>
        <span class="severity-label">Info</span>
      </div>
    </div>
    <div class="severity-card suggestion">
      <div class="severity-card-inner">
        <span class="severity-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="7" r="5" stroke="currentColor" stroke-width="1.5"/><path d="M7.5 12v2a2.5 2.5 0 005 0v-2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </span>
        <span class="severity-count">${summary.suggestion}</span>
        <span class="severity-label">Suggestion</span>
      </div>
    </div>
    <div class="severity-card total">
      <div class="severity-card-inner">
        <span class="severity-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><rect x="3" y="3" width="14" height="14" rx="3" stroke="currentColor" stroke-width="1.5"/><path d="M7 10h6M10 7v6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </span>
        <span class="severity-count">${total}</span>
        <span class="severity-label">Total</span>
      </div>
    </div>
  </div>
</section>`;
}

function renderSubReport(sub: SubReport, sectionNum: number): string {
  const id = slugify(sub.title);
  return `<section id="${id}" class="sub-report">
  <h2><span class="section-index">${String(sectionNum).padStart(2, "0")}</span>${esc(sub.title)}</h2>
  <p class="sub-summary">${esc(sub.summary)}</p>
  ${sub.sections
    .map(
      (s) => `<div class="report-section">
    <h3><span class="h3-marker" aria-hidden="true">//</span> ${esc(s.heading)}</h3>
    ${mdToHtml(s.content)}
  </div>`,
    )
    .join("\n  ")}
  ${
    sub.findings.length > 0
      ? `<div class="findings-section">
    <h3><span class="h3-marker" aria-hidden="true">//</span> Findings <span class="findings-count">${sub.findings.length}</span></h3>
    ${sub.findings.map(renderFinding).join("\n    ")}
  </div>`
      : ""
  }
</section>`;
}

function renderTodoReport(sub: SubReport, sectionNum: number): string {
  const id = slugify(sub.title);

  // Classify sections by priority for color coding
  const priorityClass = (heading: string): string => {
    const h = heading.toLowerCase();
    if (h.includes("critical") || h.includes("immediate")) return "priority-critical";
    if (h.includes("quick win") || h.includes("low effort") || h.includes("high impact"))
      return "priority-quickwins";
    if (h.includes("planned") || h.includes("improvement")) return "priority-planned";
    if (h.includes("nice") || h.includes("optional") || h.includes("summary"))
      return "priority-nicetohave";
    return "";
  };

  return `<section id="${id}" class="sub-report todo-section">
  <div class="todo-header">
    <h2><span class="section-index">${String(sectionNum).padStart(2, "0")}</span>${esc(sub.title)}</h2>
    <button class="todo-copy-btn" onclick="copyTodo()" title="Copy todo list as markdown">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="5" y="5" width="9" height="9" rx="1.5" stroke="currentColor" stroke-width="1.5"/><path d="M11 5V3.5A1.5 1.5 0 009.5 2h-6A1.5 1.5 0 002 3.5v6A1.5 1.5 0 003.5 11H5" stroke="currentColor" stroke-width="1.5"/></svg>
      Copy Markdown
    </button>
  </div>
  <p class="sub-summary">${esc(sub.summary)}</p>
  ${sub.sections
    .map((s) => {
      const pClass = priorityClass(s.heading);
      return `<div class="report-section todo-priority-group">
    ${pClass ? `<div class="todo-priority-label ${pClass}">${esc(s.heading)}</div>` : `<h3><span class="h3-marker" aria-hidden="true">//</span> ${esc(s.heading)}</h3>`}
    ${mdToHtml(s.content)}
  </div>`;
    })
    .join("\n  ")}
  <template id="todo-raw">${esc(buildTodoMarkdown(sub))}</template>
</section>`;
}

function buildTodoMarkdown(sub: SubReport): string {
  const parts: string[] = [];
  parts.push(`# ${sub.title}\n\n`);
  parts.push(`> ${sub.summary}\n\n`);
  for (const section of sub.sections) {
    parts.push(`## ${section.heading}\n\n`);
    parts.push(section.content);
    parts.push("\n\n");
  }
  return parts.join("");
}

function renderFinding(finding: Finding): string {
  const sev = finding.severity;
  return `<details class="finding finding-${sev}">
  <summary>
    <span class="finding-chevron" aria-hidden="true">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M4 2l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </span>
    <span class="badge badge-${sev}">${sev.toUpperCase()}</span>
    <span class="finding-title">${esc(finding.title)}</span>
    ${finding.effort ? `<span class="effort effort-${finding.effort}"><span class="effort-dot"></span>${finding.effort}</span>` : ""}
  </summary>
  <div class="finding-body">
    <p>${esc(finding.description)}</p>
    ${finding.files.length > 0 ? `<div class="finding-files"><span class="finding-files-label">FILES</span>${finding.files.map((f) => `<code class="inline">${esc(f)}</code>`).join("")}</div>` : ""}
    ${finding.codeSnippet ? `<pre><code>${esc(finding.codeSnippet)}</code></pre>` : ""}
    <div class="finding-recommendation"><span class="finding-rec-label">RECOMMENDATION</span>${esc(finding.recommendation)}</div>
  </div>
</details>`;
}

function renderFindingsAppendix(sortedFindings: Finding[], sectionNum: number): string {
  return `<section id="all-findings">
  <h2><span class="section-index">${String(sectionNum).padStart(2, "0")}</span>All Findings by Severity</h2>
  ${sortedFindings.map(renderFinding).join("\n  ")}
</section>`;
}

// -- Utils ──────────────────────────────────────────────────────────────

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

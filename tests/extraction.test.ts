import { describe, test, expect } from "bun:test";
import {
  extractJsonFromText,
  extractSubReport,
  normalizeSeverity,
  normalizeEffort,
} from "../src/pipeline/extraction.js";

// ── extractJsonFromText ─────────────────────────────────────────────────

describe("extractJsonFromText", () => {
  test("extracts JSON from valid <report> tags", () => {
    const input = `Some analysis text here.
<report>
{"title": "Test", "sections": [{"heading": "A", "content": "B"}], "findings": []}
</report>`;
    const result = extractJsonFromText(input);
    expect(result).not.toBeNull();
    const parsed = JSON.parse(result!);
    expect(parsed.title).toBe("Test");
    expect(parsed.sections).toHaveLength(1);
  });

  test("extracts the LAST <report> block when multiple exist", () => {
    const input = `The agent mentioned <report> tags earlier.
<report>
{"title": "Wrong", "sections": [], "findings": []}
</report>
Some more analysis...
<report>
{"title": "Correct", "sections": [{"heading": "X", "content": "Y"}], "findings": []}
</report>`;
    const result = extractJsonFromText(input);
    expect(result).not.toBeNull();
    const parsed = JSON.parse(result!);
    expect(parsed.title).toBe("Correct");
  });

  test("strips code block markers inside report tags", () => {
    const input = `<report>
\`\`\`json
{"title": "Wrapped", "sections": [{"heading": "A", "content": "B"}], "findings": []}
\`\`\`
</report>`;
    const result = extractJsonFromText(input);
    expect(result).not.toBeNull();
    const parsed = JSON.parse(result!);
    expect(parsed.title).toBe("Wrapped");
  });

  test("returns null when no report tags or JSON found", () => {
    const input = "This is just plain text with no JSON content.";
    const result = extractJsonFromText(input);
    expect(result).toBeNull();
  });

  test("falls back to JSON with 'sections' key when no tags present", () => {
    const input = `Here is the report:
{"title": "Fallback", "sections": [{"heading": "H", "content": "C"}], "findings": []}
End of output.`;
    const result = extractJsonFromText(input);
    expect(result).not.toBeNull();
    const parsed = JSON.parse(result!);
    expect(parsed.title).toBe("Fallback");
  });

  test("handles empty report tags", () => {
    const input = "<report></report>";
    const result = extractJsonFromText(input);
    // Empty string is truthy but not valid JSON - that's OK, extractJsonFromText returns raw string
    expect(result).toBe("");
  });
});

// ── normalizeSeverity ───────────────────────────────────────────────────

describe("normalizeSeverity", () => {
  test("maps 'critical' to 'critical'", () => {
    expect(normalizeSeverity("critical")).toBe("critical");
  });

  test("maps 'error' to 'critical'", () => {
    expect(normalizeSeverity("error")).toBe("critical");
  });

  test("maps 'high' to 'critical'", () => {
    expect(normalizeSeverity("high")).toBe("critical");
  });

  test("maps 'severe' to 'critical'", () => {
    expect(normalizeSeverity("severe")).toBe("critical");
  });

  test("maps 'warning' to 'warning'", () => {
    expect(normalizeSeverity("warning")).toBe("warning");
  });

  test("maps 'warn' to 'warning'", () => {
    expect(normalizeSeverity("warn")).toBe("warning");
  });

  test("maps 'medium' to 'warning'", () => {
    expect(normalizeSeverity("medium")).toBe("warning");
  });

  test("maps 'moderate' to 'warning'", () => {
    expect(normalizeSeverity("moderate")).toBe("warning");
  });

  test("maps 'suggestion' to 'suggestion'", () => {
    expect(normalizeSeverity("suggestion")).toBe("suggestion");
  });

  test("maps 'hint' to 'suggestion'", () => {
    expect(normalizeSeverity("hint")).toBe("suggestion");
  });

  test("maps 'improvement' to 'suggestion'", () => {
    expect(normalizeSeverity("improvement")).toBe("suggestion");
  });

  test("maps 'enhancement' to 'suggestion'", () => {
    expect(normalizeSeverity("enhancement")).toBe("suggestion");
  });

  test("defaults unknown values to 'info'", () => {
    expect(normalizeSeverity("unknown")).toBe("info");
    expect(normalizeSeverity("")).toBe("info");
  });

  test("defaults null/undefined to 'info'", () => {
    expect(normalizeSeverity(null)).toBe("info");
    expect(normalizeSeverity(undefined)).toBe("info");
  });

  test("handles mixed case input", () => {
    expect(normalizeSeverity("CRITICAL")).toBe("critical");
    expect(normalizeSeverity("Warning")).toBe("warning");
    expect(normalizeSeverity("  HIGH  ")).toBe("critical");
  });
});

// ── normalizeEffort ─────────────────────────────────────────────────────

describe("normalizeEffort", () => {
  test("maps 'low' to 'low'", () => {
    expect(normalizeEffort("low")).toBe("low");
  });

  test("maps 'easy' to 'low'", () => {
    expect(normalizeEffort("easy")).toBe("low");
  });

  test("maps 'trivial' to 'low'", () => {
    expect(normalizeEffort("trivial")).toBe("low");
  });

  test("maps 'simple' to 'low'", () => {
    expect(normalizeEffort("simple")).toBe("low");
  });

  test("maps 'high' to 'high'", () => {
    expect(normalizeEffort("high")).toBe("high");
  });

  test("maps 'hard' to 'high'", () => {
    expect(normalizeEffort("hard")).toBe("high");
  });

  test("maps 'complex' to 'high'", () => {
    expect(normalizeEffort("complex")).toBe("high");
  });

  test("maps 'difficult' to 'high'", () => {
    expect(normalizeEffort("difficult")).toBe("high");
  });

  test("defaults unknown values to 'medium'", () => {
    expect(normalizeEffort("medium")).toBe("medium");
    expect(normalizeEffort("unknown")).toBe("medium");
    expect(normalizeEffort("")).toBe("medium");
  });

  test("defaults null/undefined to 'medium'", () => {
    expect(normalizeEffort(null)).toBe("medium");
    expect(normalizeEffort(undefined)).toBe("medium");
  });

  test("handles mixed case input", () => {
    expect(normalizeEffort("LOW")).toBe("low");
    expect(normalizeEffort("High")).toBe("high");
    expect(normalizeEffort("  EASY  ")).toBe("low");
  });
});

// ── extractSubReport ────────────────────────────────────────────────────

describe("extractSubReport", () => {
  test("extracts a valid sub-report from text with report tags", () => {
    const text = `Analysis complete.
<report>
{
  "title": "Security Audit",
  "summary": "No critical issues found",
  "sections": [{"heading": "Overview", "content": "Project is secure."}],
  "findings": [
    {
      "id": "sec-001",
      "severity": "warning",
      "category": "security",
      "title": "Outdated dependency",
      "description": "Package X is outdated",
      "files": ["package.json"],
      "recommendation": "Update package X",
      "effort": "low"
    }
  ]
}
</report>`;
    const result = extractSubReport("security-auditor", "Security Auditor", text, 5);
    expect(result.agentId).toBe("security-auditor");
    expect(result.title).toBe("Security Audit");
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].severity).toBe("warning");
    expect(result.findings[0].effort).toBe("low");
  });

  test("produces fallback sub-report when no report tags found", () => {
    const text = "This agent did not produce structured output.";
    const result = extractSubReport("code-quality-reviewer", "Code Quality", text, 3);
    expect(result.agentId).toBe("code-quality-reviewer");
    expect(result.agentName).toBe("Code Quality");
    expect(result.title).toBe("Code Quality");
    expect(result.findings).toHaveLength(0);
    expect(result.sections).toHaveLength(1);
  });

  test("normalizes fuzzy severity and effort in findings", () => {
    const text = `<report>
{
  "title": "Test",
  "summary": "Test",
  "sections": [{"heading": "A", "content": "B"}],
  "findings": [
    {
      "id": "f1",
      "severity": "error",
      "category": "security",
      "title": "Issue",
      "description": "Desc",
      "files": [],
      "recommendation": "Fix",
      "effort": "easy"
    }
  ]
}
</report>`;
    const result = extractSubReport("security-auditor", "Security", text, 1);
    expect(result.findings[0].severity).toBe("critical");
    expect(result.findings[0].effort).toBe("low");
  });
});

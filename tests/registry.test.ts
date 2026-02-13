import { describe, test, expect } from "bun:test";
import { getAgentsForReportType, getAgentById } from "../src/agents/registry.js";
import { REPORT_TYPES } from "../src/config/defaults.js";

describe("getAgentsForReportType", () => {
  test("'full-audit' returns all full-audit agents", () => {
    const agents = getAgentsForReportType("full-audit");
    const expected = [...REPORT_TYPES["full-audit"].agents];
    expect(agents).toEqual(expected);
    expect(agents.length).toBeGreaterThan(0);
  });

  test("'security-review' returns security-review agents", () => {
    const agents = getAgentsForReportType("security-review");
    const expected = [...REPORT_TYPES["security-review"].agents];
    expect(agents).toEqual(expected);
  });

  test("'unknown-type' falls back to full-audit agents", () => {
    const agents = getAgentsForReportType("unknown-type");
    const expected = [...REPORT_TYPES["full-audit"].agents];
    expect(agents).toEqual(expected);
  });

  test("known agent ID as report type returns just that agent", () => {
    const agents = getAgentsForReportType("security-auditor");
    expect(agents).toEqual(["security-auditor"]);
  });
});

describe("getAgentById", () => {
  test("'security-auditor' returns the agent definition", () => {
    const agent = getAgentById("security-auditor");
    expect(agent).toBeDefined();
    expect(agent!.id).toBe("security-auditor");
    expect(agent!.name).toBeDefined();
    expect(agent!.systemPrompt).toBeDefined();
  });

  test("'architecture-analyst' returns the agent definition", () => {
    const agent = getAgentById("architecture-analyst");
    expect(agent).toBeDefined();
    expect(agent!.id).toBe("architecture-analyst");
  });

  test("'nonexistent' returns undefined", () => {
    const agent = getAgentById("nonexistent" as any);
    expect(agent).toBeUndefined();
  });
});

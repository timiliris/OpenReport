import type { AgentDefinition, AgentId } from "../types/index.js";
import { architectureAnalyst } from "./architecture-analyst.js";
import { securityAuditor } from "./security-auditor.js";
import { codeQualityReviewer } from "./code-quality-reviewer.js";
import { dependencyAnalyzer } from "./dependency-analyzer.js";
import { performanceAnalyzer } from "./performance-analyzer.js";
import { testCoverageAnalyst } from "./test-coverage-analyst.js";
import { apiDocumentation } from "./api-documentation.js";
import { onboardingGuide } from "./onboarding-guide.js";
import { todoGenerator } from "./todo-generator.js";
import { REPORT_TYPES, type ReportTypeId } from "../config/defaults.js";

const AGENT_REGISTRY: Map<AgentId, AgentDefinition> = new Map([
  ["architecture-analyst", architectureAnalyst],
  ["security-auditor", securityAuditor],
  ["code-quality-reviewer", codeQualityReviewer],
  ["dependency-analyzer", dependencyAnalyzer],
  ["performance-analyzer", performanceAnalyzer],
  ["test-coverage-analyst", testCoverageAnalyst],
  ["api-documentation", apiDocumentation],
  ["onboarding-guide", onboardingGuide],
  ["todo-generator", todoGenerator],
]);

export function getAgentById(id: AgentId): AgentDefinition | undefined {
  return AGENT_REGISTRY.get(id);
}

export function getAllAgents(): AgentDefinition[] {
  return Array.from(AGENT_REGISTRY.values());
}

export function getAgentIds(): AgentId[] {
  return Array.from(AGENT_REGISTRY.keys());
}

export function getAgentsForReportType(reportTypeId: string): AgentId[] {
  const reportType = REPORT_TYPES[reportTypeId as ReportTypeId];
  if (reportType) {
    return [...reportType.agents] as AgentId[];
  }

  // If unknown type, try to find matching agent ID directly
  if (AGENT_REGISTRY.has(reportTypeId as AgentId)) {
    return [reportTypeId as AgentId];
  }

  // Default to full audit
  return [...REPORT_TYPES["full-audit"].agents] as AgentId[];
}

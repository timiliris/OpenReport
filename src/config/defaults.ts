import type { OpenReportConfig } from "./schema.js";

export const DEFAULT_CONFIG: OpenReportConfig = {
  defaultProvider: "claude-code",
  defaultModel: "sonnet",
  providers: {},
  output: {
    directory: ".openreport/reports",
    format: "markdown",
    includeMetadata: true,
  },
  agents: {
    maxConcurrency: 3,
    maxStepsOverride: {},
    temperature: 0.3,
    maxTokens: 8192,
  },
  scan: {
    exclude: [],
    maxFileSize: 50_000,
    maxDepth: 10,
  },
  ui: {
    theme: "auto",
    showTokenCount: true,
    streamOutput: true,
  },
  features: {
    todoList: false,
  },
};

export const REPORT_TYPES = {
  "full-audit": {
    id: "full-audit",
    name: "Full Project Audit",
    description: "Comprehensive analysis covering all aspects of the project",
    agents: [
      "architecture-analyst",
      "security-auditor",
      "code-quality-reviewer",
      "dependency-analyzer",
      "performance-analyzer",
      "test-coverage-analyst",
    ] as const,
  },
  "quick-health": {
    id: "quick-health",
    name: "Quick Health Check",
    description: "Fast overview of code quality and dependencies",
    agents: ["code-quality-reviewer", "dependency-analyzer"] as const,
  },
  "security-review": {
    id: "security-review",
    name: "Security Review",
    description: "Focused security audit of the codebase",
    agents: ["security-auditor", "dependency-analyzer"] as const,
  },
  architecture: {
    id: "architecture",
    name: "Architecture Documentation",
    description: "Architecture analysis with diagrams and patterns",
    agents: ["architecture-analyst"] as const,
  },
  dependencies: {
    id: "dependencies",
    name: "Dependency Report",
    description: "Dependency health, vulnerabilities, and licenses",
    agents: ["dependency-analyzer"] as const,
  },
  onboarding: {
    id: "onboarding",
    name: "Onboarding Guide",
    description: "New developer onboarding guide for the project",
    agents: ["onboarding-guide", "architecture-analyst"] as const,
  },
} as const;

export type ReportTypeId = keyof typeof REPORT_TYPES;

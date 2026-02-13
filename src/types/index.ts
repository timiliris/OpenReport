import type { z } from "zod";
import type {
  FindingSchema,
  SubReportSchema,
  FullReportSchema,
  ReportMetadataSchema,
} from "../schemas/report.js";

// ── Project Classification ──────────────────────────────────────────────

export interface ProjectClassification {
  language: string;
  framework: string | null;
  projectType: "web-app" | "api" | "library" | "cli" | "monorepo" | "other";
  buildTool: string | null;
  packageManager: "npm" | "yarn" | "pnpm" | "bun" | null;
  hasTests: boolean;
  hasCI: boolean;
  hasDocker: boolean;
  testFramework: string | null;
  linter: string | null;
}

// ── Agent Types ─────────────────────────────────────────────────────────

export type AgentId =
  | "architecture-analyst"
  | "security-auditor"
  | "code-quality-reviewer"
  | "dependency-analyzer"
  | "performance-analyzer"
  | "test-coverage-analyst"
  | "api-documentation"
  | "onboarding-guide"
  | "todo-generator";

export type AgentRunStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "skipped";

export interface AgentDefinition {
  id: AgentId;
  name: string;
  description: string;
  systemPrompt: string;
  maxSteps: number;
  toolSet: "base" | "extended";
  relevantFor: (classification: ProjectClassification) => boolean;
}

export interface AgentStatus {
  agentId: AgentId;
  agentName: string;
  status: AgentRunStatus;
  statusMessage?: string;
  startedAt?: Date;
  completedAt?: Date;
  tokensUsed?: { input: number; output: number };
  error?: string;
}

// ── Pipeline Types ──────────────────────────────────────────────────────

export type PipelinePhase =
  | "scanning"
  | "classifying"
  | "pre-reading"
  | "analyzing"
  | "running-agents"
  | "generating-todo"
  | "combining"
  | "saving"
  | "done"
  | "error";

export interface PipelineProgress {
  phase: PipelinePhase;
  phaseDetail?: string;
  agents: AgentStatus[];
  totalTokens: { input: number; output: number };
  startedAt: Date;
  estimatedTimeRemaining?: number;
  currentStreamText?: string;
}

// ── Report Types (inferred from Zod) ────────────────────────────────────

export type Finding = z.infer<typeof FindingSchema>;
export type SubReport = z.infer<typeof SubReportSchema>;
export type FullReport = z.infer<typeof FullReportSchema>;
export type ReportMetadata = z.infer<typeof ReportMetadataSchema>;

// ── Screen Navigation ───────────────────────────────────────────────────

export type Screen =
  | "home"
  | "config"
  | "generation"
  | "viewer"
  | "history";

export interface NavigationState {
  screen: Screen;
  params?: Record<string, string>;
}

// ── Config Types ────────────────────────────────────────────────────────

export interface ProviderConfig {
  apiKey?: string;
  baseURL?: string;
}

// ── File Tree Types ─────────────────────────────────────────────────────

export interface FileTreeNode {
  name: string;
  path: string;
  type: "file" | "directory";
  language?: string;
  size?: number;
  isLarge?: boolean;
  children?: FileTreeNode[];
}

import { EventEmitter } from "events";
import type {
  AgentId,
  AgentStatus,
  AgentRunStatus,
  PipelinePhase,
  PipelineProgress,
} from "../types/index.js";

/** Maximum characters retained per agent stream to prevent unbounded memory growth. */
const MAX_STREAM_TEXT = 2000;

// ── Typed EventEmitter ─────────────────────────────────────────────────
// Maps each event name to its listener signature. This ensures that
// .on(), .emit(), and .off() calls are statically checked.

export type ProgressEventMap = {
  phaseChange: [phase: PipelinePhase];
  phaseDetailChange: [detail: string];
  agentStatusChange: [status: AgentStatus];
  streamText: [text: string, agentId: AgentId];
  tokenUpdate: [tokens: { input: number; output: number }];
  warning: [message: string];
  complete: [progress: PipelineProgress];
};

/**
 * A thin typed wrapper around Node's EventEmitter.
 * Constrains `on`, `off`, `once`, and `emit` to the keys / signatures
 * declared in the supplied event map `T`, where each value is a tuple
 * of the event's argument types.
 */
interface ITypedEmitter<T extends Record<string, unknown[]>> {
  on<K extends keyof T & string>(event: K, listener: (...args: T[K]) => void): this;
  off<K extends keyof T & string>(event: K, listener: (...args: T[K]) => void): this;
  once<K extends keyof T & string>(event: K, listener: (...args: T[K]) => void): this;
  emit<K extends keyof T & string>(event: K, ...args: T[K]): boolean;
}

// Re-export EventEmitter cast through the typed interface so that
// ProgressTracker inherits the real implementation while exposing
// only the type-safe signatures to consumers.
const TypedEventEmitter = EventEmitter as {
  new <T extends Record<string, unknown[]>>(): ITypedEmitter<T> & EventEmitter;
};

export class ProgressTracker extends TypedEventEmitter<ProgressEventMap> {
  private agents: Map<AgentId, AgentStatus> = new Map();
  private phase: PipelinePhase = "scanning";
  private phaseDetail = "";
  private totalTokens = { input: 0, output: 0 };
  private previousTokens: Map<AgentId, { input: number; output: number }> = new Map();
  private startedAt: Date = new Date();
  private currentStreamText = "";
  private agentStreamTexts: Map<AgentId, string> = new Map();

  setPhase(phase: PipelinePhase): void {
    this.phase = phase;
    this.phaseDetail = "";
    this.emit("phaseChange", phase);
  }

  setPhaseDetail(detail: string): void {
    this.phaseDetail = detail;
    this.emit("phaseDetailChange", detail);
  }

  registerAgent(agentId: AgentId, agentName: string): void {
    const status: AgentStatus = {
      agentId,
      agentName,
      status: "pending",
    };
    this.agents.set(agentId, status);
    this.emit("agentStatusChange", { ...status });
  }

  updateAgentStatus(
    agentId: AgentId,
    status: AgentRunStatus,
    message?: string
  ): void {
    const agent = this.agents.get(agentId);
    if (!agent) return;

    agent.status = status;
    if (message) agent.statusMessage = message;

    if (status === "running" && !agent.startedAt) {
      agent.startedAt = new Date();
    }
    if (status === "completed" || status === "failed") {
      agent.completedAt = new Date();
    }

    this.agents.set(agentId, agent);
    this.emit("agentStatusChange", { ...agent });
  }

  setAgentError(agentId: AgentId, error: string): void {
    const agent = this.agents.get(agentId);
    if (!agent) return;

    agent.status = "failed";
    agent.error = error;
    agent.completedAt = new Date();
    this.agents.set(agentId, agent);
    this.emit("agentStatusChange", { ...agent });
  }

  updateAgentTokens(
    agentId: AgentId,
    tokens: { input: number; output: number }
  ): void {
    const agent = this.agents.get(agentId);
    if (!agent) return;

    agent.tokensUsed = tokens;
    this.agents.set(agentId, agent);

    // O(1) delta update: subtract previous values, add new ones
    const prev = this.previousTokens.get(agentId) || { input: 0, output: 0 };
    this.totalTokens.input += tokens.input - prev.input;
    this.totalTokens.output += tokens.output - prev.output;
    this.previousTokens.set(agentId, { input: tokens.input, output: tokens.output });

    this.emit("tokenUpdate", { ...this.totalTokens });
    this.emit("agentStatusChange", { ...agent });
  }

  /** Set base token count (e.g. from orchestrator) before agents run. Agent deltas add on top. */
  setBaseTokens(tokens: { input: number; output: number }): void {
    this.totalTokens = { ...tokens };
    this.emit("tokenUpdate", { ...this.totalTokens });
  }

  addStreamText(delta: string, agentId: AgentId): void {
    const existing = this.agentStreamTexts.get(agentId) || "";
    let updated = existing + delta;
    if (updated.length > MAX_STREAM_TEXT) {
      updated = updated.slice(-MAX_STREAM_TEXT);
    }
    this.agentStreamTexts.set(agentId, updated);
    this.currentStreamText = updated;
    this.emit("streamText", delta, agentId);
  }

  getProgress(): PipelineProgress {
    const agents = Array.from(this.agents.values());
    const completed = agents.filter(
      (a) => a.status === "completed" || a.status === "failed"
    ).length;
    const total = agents.length;

    let estimatedTimeRemaining: number | undefined;
    if (completed > 0 && completed < total) {
      const elapsed = Date.now() - this.startedAt.getTime();
      const avgTimePerAgent = elapsed / completed;
      estimatedTimeRemaining = Math.round(
        avgTimePerAgent * (total - completed) / 1000
      );
    }

    return {
      phase: this.phase,
      phaseDetail: this.phaseDetail || undefined,
      agents,
      totalTokens: { ...this.totalTokens },
      startedAt: this.startedAt,
      estimatedTimeRemaining,
      currentStreamText: this.currentStreamText,
    };
  }

  getCompletionPercentage(): number {
    const agents = Array.from(this.agents.values());
    if (agents.length === 0) return 0;

    const completed = agents.filter(
      (a) =>
        a.status === "completed" ||
        a.status === "failed" ||
        a.status === "skipped"
    ).length;

    return Math.round((completed / agents.length) * 100);
  }

  reset(): void {
    this.agents.clear();
    this.phase = "scanning";
    this.phaseDetail = "";
    this.totalTokens = { input: 0, output: 0 };
    this.previousTokens.clear();
    this.startedAt = new Date();
    this.currentStreamText = "";
    this.agentStreamTexts.clear();
  }
}

import { describe, test, expect, beforeEach } from "bun:test";
import { ProgressTracker } from "../src/pipeline/progress.js";
import type { AgentId, PipelinePhase } from "../src/types/index.js";

describe("ProgressTracker", () => {
  let tracker: ProgressTracker;

  beforeEach(() => {
    tracker = new ProgressTracker();
  });

  // ── Phase transitions ──────────────────────────────────────────────────

  describe("phase transitions", () => {
    test("starts with scanning phase", () => {
      const progress = tracker.getProgress();
      expect(progress.phase).toBe("scanning");
    });

    test("setPhase changes the current phase", () => {
      tracker.setPhase("analyzing");
      expect(tracker.getProgress().phase).toBe("analyzing");
    });

    test("setPhase emits phaseChange event", () => {
      let emittedPhase: PipelinePhase | undefined;
      tracker.on("phaseChange", (phase) => {
        emittedPhase = phase;
      });
      tracker.setPhase("combining");
      expect(emittedPhase).toBe("combining");
    });

    test("setPhase clears phaseDetail", () => {
      tracker.setPhaseDetail("some detail");
      tracker.setPhase("saving");
      expect(tracker.getProgress().phaseDetail).toBeUndefined();
    });

    test("setPhaseDetail sets the detail and emits event", () => {
      let emittedDetail: string | undefined;
      tracker.on("phaseDetailChange", (detail) => {
        emittedDetail = detail;
      });
      tracker.setPhaseDetail("Running agent 1/3");
      expect(emittedDetail).toBe("Running agent 1/3");
    });
  });

  // ── Agent registration ─────────────────────────────────────────────────

  describe("agent registration", () => {
    test("registerAgent populates the agent status list", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");
      tracker.registerAgent("code-quality-reviewer", "Code Quality Reviewer");

      const progress = tracker.getProgress();
      expect(progress.agents).toHaveLength(2);
      expect(progress.agents[0].agentId).toBe("security-auditor");
      expect(progress.agents[0].agentName).toBe("Security Auditor");
      expect(progress.agents[0].status).toBe("pending");
    });

    test("registerAgent emits agentStatusChange event", () => {
      let emittedAgentId: AgentId | undefined;
      tracker.on("agentStatusChange", (status) => {
        emittedAgentId = status.agentId;
      });
      tracker.registerAgent("architecture-analyst", "Architecture Analyst");
      expect(emittedAgentId).toBe("architecture-analyst");
    });
  });

  // ── Agent status updates ───────────────────────────────────────────────

  describe("agent status updates", () => {
    test("updateAgentStatus changes the agent status", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");
      tracker.updateAgentStatus("security-auditor", "running");

      const agents = tracker.getProgress().agents;
      expect(agents[0].status).toBe("running");
    });

    test("updateAgentStatus emits agentStatusChange event", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");

      let emittedStatus: string | undefined;
      tracker.on("agentStatusChange", (status) => {
        emittedStatus = status.status;
      });

      tracker.updateAgentStatus("security-auditor", "completed");
      expect(emittedStatus).toBe("completed");
    });

    test("updateAgentStatus sets startedAt when running", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");
      tracker.updateAgentStatus("security-auditor", "running");

      const agents = tracker.getProgress().agents;
      expect(agents[0].startedAt).toBeInstanceOf(Date);
    });

    test("updateAgentStatus sets completedAt when completed or failed", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");
      tracker.updateAgentStatus("security-auditor", "running");
      tracker.updateAgentStatus("security-auditor", "completed");

      const agents = tracker.getProgress().agents;
      expect(agents[0].completedAt).toBeInstanceOf(Date);
    });

    test("updateAgentStatus sets statusMessage when provided", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");
      tracker.updateAgentStatus("security-auditor", "running", "Analyzing files...");

      const agents = tracker.getProgress().agents;
      expect(agents[0].statusMessage).toBe("Analyzing files...");
    });

    test("updateAgentStatus ignores unknown agent IDs", () => {
      // Should not throw
      tracker.updateAgentStatus("nonexistent" as AgentId, "running");
      expect(tracker.getProgress().agents).toHaveLength(0);
    });
  });

  // ── Token counting ─────────────────────────────────────────────────────

  describe("token counting", () => {
    test("addTokens accumulates total tokens", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");
      tracker.registerAgent("code-quality-reviewer", "Code Quality Reviewer");

      tracker.updateAgentTokens("security-auditor", { input: 100, output: 50 });
      tracker.updateAgentTokens("code-quality-reviewer", { input: 200, output: 75 });

      const progress = tracker.getProgress();
      expect(progress.totalTokens.input).toBe(300);
      expect(progress.totalTokens.output).toBe(125);
    });

    test("addTokens emits tokenUpdate event", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");

      let emittedTokens: { input: number; output: number } | undefined;
      tracker.on("tokenUpdate", (tokens) => {
        emittedTokens = tokens;
      });

      tracker.updateAgentTokens("security-auditor", { input: 100, output: 50 });
      expect(emittedTokens).toEqual({ input: 100, output: 50 });
    });

    test("addTokens uses delta update on repeated calls for same agent", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");

      tracker.updateAgentTokens("security-auditor", { input: 100, output: 50 });
      tracker.updateAgentTokens("security-auditor", { input: 150, output: 80 });

      const progress = tracker.getProgress();
      // Should be 150/80, not 250/130 (delta update)
      expect(progress.totalTokens.input).toBe(150);
      expect(progress.totalTokens.output).toBe(80);
    });
  });

  // ── Stream text ────────────────────────────────────────────────────────

  describe("stream text", () => {
    test("addStreamText accumulates text per agent", () => {
      tracker.addStreamText("Hello ", "security-auditor");
      tracker.addStreamText("world", "security-auditor");

      const progress = tracker.getProgress();
      expect(progress.currentStreamText).toBe("Hello world");
    });

    test("addStreamText emits streamText event", () => {
      let emittedText: string | undefined;
      let emittedAgentId: AgentId | undefined;
      tracker.on("streamText", (text, agentId) => {
        emittedText = text;
        emittedAgentId = agentId;
      });

      tracker.addStreamText("chunk", "security-auditor");
      expect(emittedText).toBe("chunk");
      expect(emittedAgentId).toBe("security-auditor");
    });
  });

  // ── Completion percentage ──────────────────────────────────────────────

  describe("completion percentage", () => {
    test("returns 0 when no agents are registered", () => {
      expect(tracker.getCompletionPercentage()).toBe(0);
    });

    test("calculates percentage based on agent statuses", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");
      tracker.registerAgent("code-quality-reviewer", "Code Quality Reviewer");
      tracker.registerAgent("architecture-analyst", "Architecture Analyst");
      tracker.registerAgent("dependency-analyzer", "Dependency Analyzer");

      tracker.updateAgentStatus("security-auditor", "completed");
      tracker.updateAgentStatus("code-quality-reviewer", "failed");
      // architecture-analyst and dependency-analyzer are still pending

      // 2 out of 4 are done = 50%
      expect(tracker.getCompletionPercentage()).toBe(50);
    });

    test("counts skipped agents as completed for percentage", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");
      tracker.registerAgent("code-quality-reviewer", "Code Quality Reviewer");

      tracker.updateAgentStatus("security-auditor", "completed");
      tracker.updateAgentStatus("code-quality-reviewer", "skipped");

      expect(tracker.getCompletionPercentage()).toBe(100);
    });
  });

  // ── Reset ──────────────────────────────────────────────────────────────

  describe("reset", () => {
    test("clears all state", () => {
      tracker.registerAgent("security-auditor", "Security Auditor");
      tracker.updateAgentStatus("security-auditor", "running");
      tracker.updateAgentTokens("security-auditor", { input: 100, output: 50 });
      tracker.addStreamText("some text", "security-auditor");
      tracker.setPhase("analyzing");
      tracker.setPhaseDetail("detail");

      tracker.reset();

      const progress = tracker.getProgress();
      expect(progress.phase).toBe("scanning");
      expect(progress.phaseDetail).toBeUndefined();
      expect(progress.agents).toHaveLength(0);
      expect(progress.totalTokens).toEqual({ input: 0, output: 0 });
      expect(progress.currentStreamText).toBe("");
    });
  });
});

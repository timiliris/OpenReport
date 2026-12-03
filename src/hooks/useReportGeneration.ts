import type { LanguageModelV2 } from "@ai-sdk/provider";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { orchestrate } from "../agents/orchestrator.js";
import type { OpenReportConfig } from "../config/schema.js";
import type { ProgressTracker } from "../pipeline/progress.js";
import { saveReport } from "../storage/report-store.js";
import type { AgentStatus, FullReport, PipelinePhase } from "../types/index.js";
import { getErrorMessage } from "../utils/format.js";

// ── Public interface ─────────────────────────────────────────────────

export interface UseReportGenerationOptions {
  projectRoot: string;
  reportType: string;
  model: LanguageModelV2;
  modelId: string;
  config: OpenReportConfig;
  generateTodoList?: boolean;
}

export interface ReportGenerationState {
  phase: PipelinePhase;
  phaseDetail: string;
  agents: AgentStatus[];
  agentStreams: Record<string, string>;
  error: string | null;
  report: FullReport | null;
  tokens: { input: number; output: number };
  elapsed: number;
  startedAt: number;
}

export interface UseReportGenerationResult extends ReportGenerationState {
  abort: () => void;
}

// ── Constants ────────────────────────────────────────────────────────

/** Maximum characters retained per agent stream to prevent unbounded memory growth. */
const MAX_STREAM_TEXT = 2000;

/** Interval (ms) to flush batched stream updates to React state. */
const STREAM_FLUSH_INTERVAL = 200;

// ── Hook implementation ──────────────────────────────────────────────

export function useReportGeneration(
  options: UseReportGenerationOptions,
): UseReportGenerationResult {
  const { projectRoot, reportType, model, modelId, config, generateTodoList } = options;

  const [phase, setPhase] = useState<PipelinePhase>("scanning");
  const [phaseDetail, setPhaseDetail] = useState<string>("");
  const [agents, setAgents] = useState<AgentStatus[]>([]);
  const [agentStreams, setAgentStreams] = useState<Record<string, string>>({});
  const [tokens, setTokens] = useState({ input: 0, output: 0 });
  const [startedAt] = useState(Date.now());
  const [report, setReport] = useState<FullReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const abortControllerRef = useRef(new AbortController());
  const progressRef = useRef<ProgressTracker | null>(null);

  // Batched stream updates: accumulate deltas in a ref and flush periodically
  const pendingStreamDeltas = useRef<Record<string, string>>({});
  const streamFlushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const abort = useCallback(() => {
    abortControllerRef.current.abort();
  }, []);

  // Orchestration logic
  const startGeneration = useCallback(async () => {
    try {
      const result = await orchestrate({
        projectRoot,
        reportType,
        model,
        modelId,
        config,
        generateTodoList: generateTodoList ?? config.features?.todoList ?? false,
        signal: abortControllerRef.current.signal,
        onProgress: (progress) => {
          progressRef.current = progress;
          progress.on("phaseChange", (p: PipelinePhase) => {
            setPhase(p);
            setPhaseDetail("");
          });
          progress.on("phaseDetailChange", (detail: string) => setPhaseDetail(detail));
          progress.on("agentStatusChange", (status: AgentStatus) => {
            setAgents((prev) => {
              const existing = prev.findIndex((a) => a.agentId === status.agentId);
              if (existing >= 0) {
                const updated = [...prev];
                updated[existing] = status;
                return updated;
              }
              return [...prev, status];
            });

            // Clear stream text when an agent completes
            if (
              status.status === "completed" ||
              status.status === "failed" ||
              status.status === "skipped"
            ) {
              setAgentStreams((prev) => {
                const next = { ...prev };
                delete next[status.agentId];
                return next;
              });
            }
          });

          // Per-agent stream tracking — receives deltas, batches updates every 200ms
          progress.on("streamText", (delta: string, agentId: string) => {
            if (!agentId) return;
            pendingStreamDeltas.current[agentId] =
              (pendingStreamDeltas.current[agentId] || "") + delta;

            if (!streamFlushTimer.current) {
              streamFlushTimer.current = setTimeout(() => {
                const deltas = { ...pendingStreamDeltas.current };
                pendingStreamDeltas.current = {};
                streamFlushTimer.current = null;

                setAgentStreams((prev) => {
                  const next = { ...prev };
                  for (const [id, d] of Object.entries(deltas)) {
                    let updated = (next[id] || "") + d;
                    if (updated.length > MAX_STREAM_TEXT) {
                      updated = updated.slice(-MAX_STREAM_TEXT);
                    }
                    next[id] = updated;
                  }
                  return next;
                });
              }, STREAM_FLUSH_INTERVAL);
            }
          });

          progress.on("tokenUpdate", (t: { input: number; output: number }) => {
            setTokens(t);
          });
        },
      });

      setReport(result.report);
      await saveReport(projectRoot, result.report);
    } catch (err: unknown) {
      if (abortControllerRef.current.signal.aborted) return;
      setError(getErrorMessage(err));
    }
  }, [projectRoot, reportType, model, modelId, config, generateTodoList]);

  // Start once on mount. Including startGeneration would abort and restart
  // the pipeline whenever its identity changes (e.g. a new config object).
  // biome-ignore lint/correctness/useExhaustiveDependencies: start generation only on mount
  useEffect(() => {
    startGeneration();
    return () => {
      abortControllerRef.current.abort();
      progressRef.current?.removeAllListeners();
      if (streamFlushTimer.current) {
        clearTimeout(streamFlushTimer.current);
        streamFlushTimer.current = null;
      }
    };
  }, []);

  // Timer for elapsed time
  useEffect(() => {
    if (report || error) return;
    const timer = setInterval(() => {
      setElapsed(Date.now() - startedAt);
    }, 1000);
    return () => clearInterval(timer);
  }, [report, error, startedAt]);

  return {
    phase,
    phaseDetail,
    agents,
    agentStreams,
    error,
    report,
    tokens,
    elapsed,
    startedAt,
    abort,
  };
}

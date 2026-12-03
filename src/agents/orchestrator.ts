import type { LanguageModelV2 } from "@ai-sdk/provider";
import type { OpenReportConfig } from "../config/schema.js";
import { ProgressTracker } from "../pipeline/progress.js";
import { runPipeline } from "../pipeline/runner.js";
import type { FullReport } from "../types/index.js";

export interface OrchestratorOptions {
  projectRoot: string;
  reportType: string;
  model: LanguageModelV2;
  modelId: string;
  config: OpenReportConfig;
  onProgress?: (progress: ProgressTracker) => void;
  signal?: AbortSignal;
  generateTodoList?: boolean;
}

export async function orchestrate(
  options: OrchestratorOptions,
): Promise<{ report: FullReport; progress: ProgressTracker }> {
  const { projectRoot, reportType, model, modelId, config, onProgress, signal, generateTodoList } =
    options;

  const progress = new ProgressTracker();

  if (onProgress) {
    onProgress(progress);
  }

  const report = await runPipeline({
    projectRoot,
    reportType,
    model,
    modelId,
    config,
    progress,
    signal,
    generateTodoList,
  });

  return { report, progress };
}

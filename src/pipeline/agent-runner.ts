import type { LanguageModelV2 } from "@ai-sdk/provider";
import { generateText, stepCountIs, streamText } from "ai";
import { getAgentById } from "../agents/registry.js";
import type { OpenReportConfig } from "../config/schema.js";
import { getRelevantFilePaths } from "../ingestion/context-selector.js";
import { estimateTokens } from "../ingestion/token-budget.js";
import {
  type BaseTools,
  createBaseTools,
  createExtendedTools,
  type ExtendedTools,
} from "../tools/index.js";
import type { AgentDefinition, AgentId, SubReport } from "../types/index.js";
import { debugLog } from "../utils/debug.js";
import { getErrorMessage } from "../utils/format.js";
import { buildFileContentBlock, type SharedContext } from "./context.js";
import { extractSubReport } from "./extraction.js";
import type { ProgressTracker } from "./progress.js";

// ── Retry with exponential backoff ───────────────────────────────────────

export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 2,
  baseDelay = 2000,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= maxRetries || !isRetryableError(err)) throw err;
      const delay = baseDelay * 2 ** attempt;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

export function isRetryableError(err: unknown): boolean {
  if (err instanceof Error) {
    if (err.name === "AbortError") return false;

    const status = (err as unknown as Record<string, unknown>).status;
    if (typeof status === "number") {
      if (status === 401 || status === 403) return false;
      if (status === 429 || status >= 500) return true;
    }
    const code = (err as unknown as Record<string, unknown>).code;
    if (typeof code === "string") {
      if (code === "ECONNRESET" || code === "ECONNREFUSED" || code === "ETIMEDOUT") return true;
    }

    const msg = err.message.toLowerCase();
    if (
      msg.includes("401") ||
      msg.includes("403") ||
      msg.includes("authentication") ||
      msg.includes("unauthorized")
    )
      return false;
    if (
      msg.includes("429") ||
      msg.includes("rate limit") ||
      msg.includes("timeout") ||
      msg.includes("econnreset") ||
      msg.includes("econnrefused") ||
      msg.includes("500") ||
      msg.includes("502") ||
      msg.includes("503") ||
      msg.includes("504") ||
      msg.includes("fetch failed")
    )
      return true;
  }
  return false;
}

// ── Streaming throttle helper ────────────────────────────────────────────

export function createStreamThrottle(onUpdate: (preview: string) => void, intervalMs = 500) {
  let fullText = "";
  let lastUpdate = 0;
  return {
    push(chunk: string) {
      fullText += chunk;
      const now = Date.now();
      if (now - lastUpdate > intervalMs) {
        lastUpdate = now;
        onUpdate(fullText.slice(-120).replace(/\n/g, " "));
      }
    },
    getFullText() {
      return fullText;
    },
  };
}

// ── Shared agent context preparation ────────────────────────────────────

interface PreparedAgentContext {
  agentDef: AgentDefinition;
  relevantFiles: string[];
  contextWithFiles: string;
  tools: BaseTools | ExtendedTools;
}

function prepareAgentContext(
  agentId: AgentId,
  projectRoot: string,
  sharedContext: SharedContext,
): PreparedAgentContext | null {
  const agentDef = getAgentById(agentId);
  if (!agentDef) return null;

  const relevantFiles =
    sharedContext.agentFilePaths?.get(agentId) ??
    getRelevantFilePaths(agentId, sharedContext.fileTree);
  const fileContentBlock = buildFileContentBlock(sharedContext, relevantFiles);
  const orchestratorSection = sharedContext.orchestratorAnalysis
    ? `## Orchestrator Project Overview\n> This analysis was produced by a preliminary scan of the project. Use it as context for your specialized analysis.\n\n${sharedContext.orchestratorAnalysis}`
    : "";
  const contextWithFiles = [sharedContext.contextInfo, orchestratorSection, fileContentBlock]
    .filter(Boolean)
    .join("\n\n");

  const tools =
    agentDef.toolSet === "extended"
      ? (sharedContext.extendedTools ?? createExtendedTools(projectRoot))
      : (sharedContext.baseTools ?? createBaseTools(projectRoot));

  return { agentDef, relevantFiles, contextWithFiles, tools };
}

// ── Prompt building ─────────────────────────────────────────────────────

export function buildAnalysisPrompt(
  agentId: string,
  agentName: string,
  contextInfo: string,
): string {
  return `Analyze this project and produce a structured sub-report.
Start your analysis directly from the pre-loaded source files provided below. Only use tools to read additional files not already provided.

${contextInfo}

After your analysis, output your findings as a JSON object wrapped in <report> tags.

IMPORTANT: Output ONLY the JSON inside <report> tags — no code fences, no extra text around it.

<report>
{
  "title": "Your Section Title",
  "summary": "Brief 1-2 sentence summary of findings",
  "sections": [
    { "heading": "Section Name", "content": "Detailed markdown content for this section..." }
  ],
  "findings": [
    {
      "id": "unique-id",
      "severity": "critical|warning|info|suggestion",
      "category": "security|performance|architecture|code-quality|dependency|testing|documentation|maintainability",
      "title": "Short finding title",
      "description": "Detailed description of the issue",
      "files": ["path/to/file.ts"],
      "recommendation": "How to fix this",
      "effort": "low|medium|high"
    }
  ]
}
</report>

Rules for the JSON:
- severity MUST be exactly one of: critical, warning, info, suggestion
- effort MUST be exactly one of: low, medium, high
- sections[].content should be proper Markdown (headings, lists, code blocks, bold/italic)
- Each section should cover a distinct aspect of your analysis
- findings should be specific, actionable items`;
}

// ── Orchestrator: global project analysis before specialized agents ──────

const ORCHESTRATOR_PROMPT = `You are a senior software architect performing a preliminary analysis of a codebase.
Your goal is to produce a concise project overview that will be shared with specialized analysis agents.

Analyze the provided project information and source files, then produce a structured overview covering:

1. **Architecture Overview** - What kind of project is this? What's the high-level architecture?
2. **Key Components** - What are the main modules/components and their responsibilities?
3. **Technology Stack** - Key technologies, frameworks, libraries in use
4. **Code Patterns** - What patterns are used (MVC, Repository, etc.)? Any anti-patterns?
5. **Entry Points** - Where does the application start? What are the main flows?
6. **Areas of Concern** - What stands out as potentially problematic at first glance?

Keep your analysis factual and concise (aim for 800-1500 words). Reference specific files when relevant.
This overview will be provided to specialized agents (security, performance, code quality, etc.) so they can focus on their domain without re-discovering the project structure.

Output your analysis as plain markdown (no JSON, no tags).`;

export async function runOrchestratorAgent(
  model: LanguageModelV2,
  sharedContext: SharedContext,
  config: OpenReportConfig,
  progress: ProgressTracker,
  signal?: AbortSignal,
): Promise<string> {
  const allPaths = [...sharedContext.fileContents.keys()];
  const fileContentBlock = buildFileContentBlock(sharedContext, allPaths);

  const prompt = `${ORCHESTRATOR_PROMPT}

${sharedContext.contextInfo}

${fileContentBlock}

Produce your project overview now.`;

  try {
    const estimatedInputTokens = estimateTokens(prompt);

    const fullText = await withRetry(async () => {
      const result = await streamText({
        model,
        prompt,
        maxOutputTokens: config.agents.maxTokens,
        temperature: 0.3,
        abortSignal: signal,
      });

      let outputCharCount = 0;
      const throttle = createStreamThrottle((preview) => {
        progress.setPhaseDetail(preview);
        progress.setBaseTokens({
          input: estimatedInputTokens,
          output: Math.ceil(outputCharCount / 4),
        });
      });

      for await (const chunk of result.textStream) {
        outputCharCount += chunk.length;
        throttle.push(chunk);
      }

      // Set final token count from actual usage
      const usage = await result.usage;
      progress.setBaseTokens({
        input: usage.inputTokens || estimatedInputTokens,
        output: usage.outputTokens || Math.ceil(outputCharCount / 4),
      });

      return throttle.getFullText();
    });

    return fullText;
  } catch (e) {
    const reason = getErrorMessage(e);
    debugLog("pipeline:orchestrator", `Orchestrator analysis failed: ${reason}`);
    progress.emit("warning", `Orchestrator analysis failed: ${reason}`);
    return "Orchestrator analysis was not available.";
  }
}

// ── Run agent via API provider (with tools + multi-step) ────────────────

export async function runAgentWithTools(
  agentId: AgentId,
  model: LanguageModelV2,
  projectRoot: string,
  sharedContext: SharedContext,
  config: OpenReportConfig,
  progress: ProgressTracker,
  signal?: AbortSignal,
): Promise<SubReport | null> {
  const ctx = prepareAgentContext(agentId, projectRoot, sharedContext);
  if (!ctx) {
    progress.setAgentError(agentId, "Agent definition not found");
    return null;
  }

  const { agentDef, relevantFiles, contextWithFiles, tools } = ctx;

  progress.updateAgentStatus(agentId, "running", "Starting analysis...");

  const maxSteps = config.agents.maxStepsOverride[agentId] || agentDef.maxSteps;

  try {
    const result = await withRetry(() =>
      generateText({
        model,
        system: agentDef.systemPrompt,
        prompt: buildAnalysisPrompt(agentId, agentDef.name, contextWithFiles),
        tools,
        stopWhen: stepCountIs(maxSteps),
        temperature: config.agents.temperature,
        maxOutputTokens: config.agents.maxTokens,
        abortSignal: signal,
        onStepFinish: (step) => {
          if (step.text) {
            progress.updateAgentStatus(agentId, "running", step.text.slice(0, 100));
            progress.addStreamText(step.text, agentId);
          }
          if (step.usage) {
            progress.updateAgentTokens(agentId, {
              input: step.usage.inputTokens ?? 0,
              output: step.usage.outputTokens ?? 0,
            });
          }
        },
      }),
    );

    const subReport = extractSubReport(
      agentId,
      agentDef.name,
      result.text,
      relevantFiles.length,
      result.usage,
    );

    progress.updateAgentStatus(agentId, "completed", "Done");
    return subReport;
  } catch (err: unknown) {
    progress.setAgentError(agentId, getErrorMessage(err));
    return null;
  }
}

// ── Run agent via CLI provider (single call, no SDK tools, streaming) ───

export async function runAgentWithCli(
  agentId: AgentId,
  model: LanguageModelV2,
  projectRoot: string,
  sharedContext: SharedContext,
  config: OpenReportConfig,
  progress: ProgressTracker,
  signal?: AbortSignal,
): Promise<SubReport | null> {
  const ctx = prepareAgentContext(agentId, projectRoot, sharedContext);
  if (!ctx) {
    progress.setAgentError(agentId, "Agent definition not found");
    return null;
  }

  const { agentDef, relevantFiles, contextWithFiles } = ctx;

  progress.updateAgentStatus(agentId, "running", "Preparing analysis...");

  const prompt = `${agentDef.systemPrompt}

${contextWithFiles}

${buildAnalysisPrompt(agentId, agentDef.name, "")}`;

  progress.updateAgentStatus(agentId, "running", "Analyzing with AI...");

  try {
    const { text: fullText, usage } = await withRetry(async () => {
      const result = await streamText({
        model,
        prompt,
        temperature: config.agents.temperature,
        maxOutputTokens: config.agents.maxTokens,
        abortSignal: signal,
      });

      const pendingChunks: string[] = [];
      const estimatedInputTokens = estimateTokens(prompt);
      let outputCharCount = 0;
      const throttle = createStreamThrottle((preview) => {
        progress.updateAgentStatus(agentId, "running", preview);
        progress.addStreamText(pendingChunks.join(""), agentId);
        progress.updateAgentTokens(agentId, {
          input: estimatedInputTokens,
          output: Math.ceil(outputCharCount / 4),
        });
        pendingChunks.length = 0;
      });

      for await (const chunk of result.textStream) {
        outputCharCount += chunk.length;
        pendingChunks.push(chunk);
        throttle.push(chunk);
      }

      const collected = throttle.getFullText();
      const u = await result.usage;
      return { text: collected, usage: u };
    });

    progress.updateAgentTokens(agentId, {
      input: usage.inputTokens ?? 0,
      output: usage.outputTokens ?? 0,
    });

    const subReport = extractSubReport(
      agentId,
      agentDef.name,
      fullText,
      relevantFiles.length,
      usage,
    );

    progress.updateAgentStatus(agentId, "completed", "Done");
    return subReport;
  } catch (err: unknown) {
    progress.setAgentError(agentId, getErrorMessage(err));
    return null;
  }
}

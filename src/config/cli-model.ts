import type {
  LanguageModelV2,
  LanguageModelV2CallOptions,
  LanguageModelV2Content,
  LanguageModelV2StreamPart,
} from "@ai-sdk/provider";
import { execFile, spawn as spawnChild } from "child_process";
import * as os from "os";
import { promisify } from "util";
import { estimateTokens } from "../ingestion/token-budget.js";
import { debugLog } from "../utils/debug.js";
import { CLI_TOOLS, type CliToolDef, getCliCommand, validateCliCommand } from "./cli-detection.js";
import { buildFullPrompt, parseToolCalls, processCliOutput } from "./cli-prompt-formatter.js";

const execFileAsync = promisify(execFile);

async function resolveWindowsCommand(
  command: string,
): Promise<{ cmd: string; args: string[]; needsShell: boolean }> {
  if (os.platform() !== "win32") {
    return { cmd: command, args: [], needsShell: false };
  }
  try {
    const { stdout } = await execFileAsync("where.exe", [command], {
      encoding: "utf-8",
      timeout: 3000,
    });
    const fullPath = stdout.trim().split("\n")[0].trim();
    if (fullPath.endsWith(".cmd") || fullPath.endsWith(".bat")) {
      return { cmd: process.env.ComSpec || "cmd.exe", args: ["/c", fullPath], needsShell: false };
    }
    return { cmd: fullPath, args: [], needsShell: false };
  } catch {
    return { cmd: command, args: [], needsShell: true };
  }
}

// ── CLI model marker for provider detection ─────────────────────────────

const cliModels = new WeakSet<LanguageModelV2>();

/** Check whether a LanguageModelV2 was created by `createCliModel`. */
export function isCliModel(model: LanguageModelV2): boolean {
  return cliModels.has(model);
}

// ── Async CLI execution (non-blocking) ──────────────────────────────────

export async function runCliAsync(
  tool: CliToolDef,
  fullPrompt: string,
  model: string | null,
  signal?: AbortSignal,
): Promise<string> {
  const command = getCliCommand(tool.id);
  validateCliCommand(command);
  const args = tool.buildArgs(model);

  const resolved = await resolveWindowsCommand(command);

  return new Promise((resolve, reject) => {
    const proc = spawnChild(resolved.cmd, [...resolved.args, ...args], {
      stdio: ["pipe", "pipe", "pipe"],
      ...(resolved.needsShell ? { shell: true } : {}),
    });

    // Propagate abort signal to kill child process
    const onAbort = () => {
      proc.kill();
    };
    if (signal) {
      if (signal.aborted) {
        proc.kill();
        reject(new Error("Aborted"));
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    proc.stdin.write(fullPrompt);
    proc.stdin.end();

    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];

    proc.stdout.on("data", (chunk: Buffer) => {
      stdoutChunks.push(chunk.toString("utf-8"));
    });

    proc.stderr.on("data", (chunk: Buffer) => {
      stderrChunks.push(chunk.toString("utf-8"));
    });

    proc.on("close", (code) => {
      signal?.removeEventListener("abort", onAbort);
      const stderr = stderrChunks.join("");
      if (code !== 0 && stderr) {
        reject(new Error(`CLI stderr: ${stderr.slice(0, 500)}`));
      } else {
        resolve(stdoutChunks.join("").trim());
      }
    });

    proc.on("error", (err) => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error(`CLI error: ${err.message}`));
    });
  });
}

// ── Stream event parsing helpers ─────────────────────────────────────────

interface ParsedStreamEvent {
  type: "text" | "usage" | "unknown";
  text?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
}

function parseStreamEvent(line: string): ParsedStreamEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  try {
    const event = JSON.parse(trimmed);

    if (
      event.type === "stream_event" &&
      event.event?.delta?.type === "text_delta" &&
      event.event.delta.text
    ) {
      return { type: "text", text: event.event.delta.text };
    }

    if (event.usage) {
      return { type: "usage", usage: event.usage };
    }

    return { type: "unknown" };
  } catch (e) {
    debugLog("cli:streamParseChunk", e);
    return null;
  }
}

function processRemainingBuffer(
  buffer: string,
  textChunks: string[],
  controller: ReadableStreamDefaultController<LanguageModelV2StreamPart>,
  usage: { inputTokens: number; outputTokens: number },
): void {
  if (!buffer.trim()) return;

  const parsed = parseStreamEvent(buffer);
  if (!parsed) return;

  if (parsed.type === "text" && parsed.text) {
    textChunks.push(parsed.text);
    controller.enqueue({ type: "text-delta", id: "0", delta: parsed.text });
  }
  if (parsed.usage) {
    if (parsed.usage.input_tokens) usage.inputTokens = parsed.usage.input_tokens;
    if (parsed.usage.output_tokens) usage.outputTokens = parsed.usage.output_tokens;
  }
}

function buildStreamFinishResult(
  textChunks: string[],
  usage: { inputTokens: number; outputTokens: number },
  fullPrompt: string,
): { finishParts: LanguageModelV2StreamPart[] } {
  const totalText = textChunks.join("");
  const toolCalls = parseToolCalls(totalText);
  const parts: LanguageModelV2StreamPart[] = [];

  if (toolCalls) {
    for (const tc of toolCalls) {
      parts.push({
        type: "tool-call",
        toolCallId: tc.toolCallId,
        toolName: tc.toolName,
        input: tc.args,
      });
    }
  }

  parts.push({
    type: "finish",
    finishReason: toolCalls ? "tool-calls" : "stop",
    usage: {
      inputTokens: usage.inputTokens || estimateTokens(fullPrompt),
      outputTokens: usage.outputTokens || estimateTokens(totalText),
      totalTokens: undefined,
    },
  });

  return { finishParts: parts };
}

// ── Streaming execution for Claude Code ─────────────────────────────────

async function streamClaude(
  tool: CliToolDef,
  fullPrompt: string,
  model: string | null,
  signal?: AbortSignal,
): Promise<ReadableStream<LanguageModelV2StreamPart>> {
  const command = getCliCommand(tool.id);
  validateCliCommand(command);
  const args = tool.buildStreamArgs(model);

  const resolved = await resolveWindowsCommand(command);

  return new ReadableStream<LanguageModelV2StreamPart>({
    start(controller) {
      const proc = spawnChild(resolved.cmd, [...resolved.args, ...args], {
        stdio: ["pipe", "pipe", "pipe"],
        ...(resolved.needsShell ? { shell: true } : {}),
      });

      const onAbort = () => {
        proc.kill();
      };
      if (signal) {
        if (signal.aborted) {
          proc.kill();
          controller.close();
          return;
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }

      proc.stdin.write(fullPrompt);
      proc.stdin.end();

      let buffer = "";
      const textChunks: string[] = [];
      const usage = { inputTokens: 0, outputTokens: 0 };
      let textStarted = false;

      proc.stdout.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf-8");
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const parsed = parseStreamEvent(line);
          if (!parsed) continue;

          if (parsed.type === "text" && parsed.text) {
            if (!textStarted) {
              controller.enqueue({ type: "text-start", id: "0" });
              textStarted = true;
            }
            textChunks.push(parsed.text);
            controller.enqueue({ type: "text-delta", id: "0", delta: parsed.text });
          }
          if (parsed.usage) {
            if (parsed.usage.input_tokens) usage.inputTokens = parsed.usage.input_tokens;
            if (parsed.usage.output_tokens) usage.outputTokens = parsed.usage.output_tokens;
          }
        }
      });

      let stderrOutput = "";
      proc.stderr.on("data", (chunk: Buffer) => {
        stderrOutput += chunk.toString("utf-8");
      });

      proc.on("close", (code) => {
        if (code !== 0 && stderrOutput) {
          debugLog("cli:stderr", stderrOutput.slice(0, 500));
        }
        signal?.removeEventListener("abort", onAbort);

        processRemainingBuffer(buffer, textChunks, controller, usage);

        if (textStarted) {
          controller.enqueue({ type: "text-end", id: "0" });
        }

        const { finishParts } = buildStreamFinishResult(textChunks, usage, fullPrompt);
        for (const part of finishParts) {
          controller.enqueue(part);
        }
        controller.close();
      });

      proc.on("error", (err) => {
        signal?.removeEventListener("abort", onAbort);
        controller.error(new Error(`CLI spawn error: ${err.message}`));
      });
    },
  });
}

// ── LanguageModelV2 implementation ──────────────────────────────────────

export function createCliModel(toolId: string, modelOverride?: string): LanguageModelV2 {
  const tool = CLI_TOOLS.find((t) => t.id === toolId);
  if (!tool) throw new Error(`Unknown CLI tool: ${toolId}`);

  const modelId = modelOverride || tool.defaultModel;

  const model: LanguageModelV2 = {
    specificationVersion: "v2" as const,
    provider: tool.id,
    modelId,
    supportedUrls: {},

    async doGenerate(options: LanguageModelV2CallOptions) {
      const fullPrompt = buildFullPrompt(options);

      // Use async spawn to avoid blocking the event loop
      const output = await runCliAsync(
        tool,
        fullPrompt,
        modelOverride || null,
        options.abortSignal,
      );

      const { cleanText, toolCalls } = processCliOutput(output);

      const content: LanguageModelV2Content[] = [];
      if (cleanText) {
        content.push({ type: "text", text: cleanText });
      }
      if (toolCalls) {
        for (const tc of toolCalls) {
          content.push({
            type: "tool-call",
            toolCallId: tc.toolCallId,
            toolName: tc.toolName,
            input: tc.args,
          });
        }
      }

      return {
        content,
        finishReason: toolCalls ? ("tool-calls" as const) : ("stop" as const),
        usage: {
          inputTokens: estimateTokens(fullPrompt),
          outputTokens: estimateTokens(output),
          totalTokens: undefined,
        },
        request: {
          body: fullPrompt,
        },
        response: {
          headers: {},
        },
        warnings: [],
      };
    },

    async doStream(options: LanguageModelV2CallOptions) {
      const fullPrompt = buildFullPrompt(options);

      // Use native streaming for Claude Code
      if (tool.supportsStreaming && tool.id === "claude-code") {
        const stream = await streamClaude(
          tool,
          fullPrompt,
          modelOverride || null,
          options.abortSignal,
        );

        return {
          stream,
          request: {
            body: fullPrompt,
          },
          response: {
            headers: {},
          },
        };
      }

      // Fallback: async execution then emit as single chunk
      const output = await runCliAsync(
        tool,
        fullPrompt,
        modelOverride || null,
        options.abortSignal,
      );

      const { cleanText, toolCalls } = processCliOutput(output);

      const stream = new ReadableStream<LanguageModelV2StreamPart>({
        start(controller) {
          if (cleanText) {
            controller.enqueue({ type: "text-start", id: "0" });
            controller.enqueue({ type: "text-delta", id: "0", delta: cleanText });
            controller.enqueue({ type: "text-end", id: "0" });
          }
          if (toolCalls) {
            for (const tc of toolCalls) {
              controller.enqueue({
                type: "tool-call",
                toolCallId: tc.toolCallId,
                toolName: tc.toolName,
                input: tc.args,
              });
            }
          }
          controller.enqueue({
            type: "finish",
            finishReason: toolCalls ? "tool-calls" : "stop",
            usage: {
              inputTokens: estimateTokens(fullPrompt),
              outputTokens: estimateTokens(output),
              totalTokens: undefined,
            },
          });
          controller.close();
        },
      });

      return {
        stream,
        request: {
          body: fullPrompt,
        },
        response: {
          headers: {},
        },
      };
    },
  };

  // Mark as CLI model for provider detection (see isCliModel)
  cliModels.add(model);

  return model;
}

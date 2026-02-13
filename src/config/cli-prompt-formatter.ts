import type { LanguageModelV2CallOptions } from "@ai-sdk/provider";
import { debugLog } from "../utils/debug.js";

// ── Prompt formatting ───────────────────────────────────────────────────

export function formatUserPrompt(
  prompt: LanguageModelV2CallOptions["prompt"]
): string {
  const parts: string[] = [];

  for (const msg of prompt) {
    switch (msg.role) {
      case "system":
        parts.push(`<system_instructions>\n${msg.content}\n</system_instructions>`);
        break;
      case "user":
        for (const part of msg.content) {
          if (part.type === "text") {
            parts.push(part.text);
          }
        }
        break;
      case "assistant":
        for (const part of msg.content) {
          if (part.type === "text") {
            parts.push(`[Assistant response]\n${part.text}`);
          }
        }
        break;
      case "tool":
        for (const part of msg.content) {
          parts.push(
            `[Tool result for ${part.toolCallId}]\n${JSON.stringify(
              part.output && typeof part.output === "object" && "value" in part.output
                ? part.output.value
                : part.output
            )}`
          );
        }
        break;
    }
  }

  return parts.join("\n\n");
}

export function formatToolsForPrompt(
  tools: LanguageModelV2CallOptions["tools"]
): string {
  if (!tools || tools.length === 0) {
    return "";
  }

  let text = "\n\n<available_tools>\n";
  text +=
    "When you need to use a tool, respond ONLY with a JSON block like:\n";
  text +=
    '```json\n{"tool_calls": [{"id": "call_1", "name": "toolName", "arguments": {...}}]}\n```\n\n';

  for (const tool of tools) {
    if (tool.type === "function") {
      text += `### ${tool.name}\n${tool.description || ""}\nParameters: ${JSON.stringify(tool.inputSchema)}\n\n`;
    }
  }

  text += "</available_tools>\n";
  return text;
}

// ── Tool call parsing ────────────────────────────────────────────────────

export type ParsedToolCall = {
  toolCallType: "function";
  toolCallId: string;
  toolName: string;
  args: string;
};

export function parseToolCalls(text: string): ParsedToolCall[] | undefined {
  const jsonMatch = text.match(
    /```json\s*\n?\s*(\{[\s\S]*?"tool_calls"[\s\S]*?\})\s*\n?\s*```/
  );
  if (!jsonMatch) return undefined;

  try {
    const parsed = JSON.parse(jsonMatch[1]);
    if (!Array.isArray(parsed.tool_calls)) return undefined;

    return parsed.tool_calls.map(
      (tc: { id?: string; name: string; arguments: unknown }, i: number) => ({
        toolCallType: "function" as const,
        toolCallId: tc.id || `call_${i}`,
        toolName: tc.name,
        args: JSON.stringify(tc.arguments || {}),
      })
    );
  } catch (e) {
    debugLog("cli:parseToolCalls", e);
    return undefined;
  }
}

// ── Shared helpers for doGenerate / doStream ─────────────────────────────

/**
 * Build the full prompt from SDK call options.
 * Shared between doGenerate and doStream to avoid duplication.
 */
export function buildFullPrompt(options: LanguageModelV2CallOptions): string {
  const toolsText = formatToolsForPrompt(options.tools);
  return formatUserPrompt(options.prompt) + toolsText;
}

/**
 * Process raw CLI output: parse tool calls and strip the tool_calls JSON block.
 * Shared between doGenerate and doStream (fallback path).
 */
export function processCliOutput(output: string): {
  cleanText: string;
  toolCalls: ParsedToolCall[] | undefined;
} {
  const toolCalls = parseToolCalls(output);
  const cleanText = toolCalls
    ? output
        .replace(
          /```json\s*\n?\s*\{[\s\S]*?"tool_calls"[\s\S]*?\}\s*\n?\s*```/,
          ""
        )
        .trim()
    : output;

  return { cleanText, toolCalls };
}

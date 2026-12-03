import { execFile } from "child_process";
import { promisify } from "util";
import { debugLog } from "../utils/debug.js";

const execFileAsync = promisify(execFile);

// ── CLI tool definitions ────────────────────────────────────────────────

export interface CliToolDef {
  id: string;
  name: string;
  detectCommand: string;
  buildArgs: (model: string | null) => string[];
  buildStreamArgs: (model: string | null) => string[];
  supportsStreaming: boolean;
  defaultModel: string;
}

export const CLI_TOOLS: CliToolDef[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    detectCommand: "claude --version",
    buildArgs: (model) => {
      const args = ["-p", "--output-format", "text"];
      if (model && model !== "sonnet") args.push("--model", model);
      return args;
    },
    buildStreamArgs: (model) => {
      const args = [
        "-p",
        "--output-format",
        "stream-json",
        "--verbose",
        "--include-partial-messages",
      ];
      if (model && model !== "sonnet") args.push("--model", model);
      return args;
    },
    supportsStreaming: true,
    defaultModel: "sonnet",
  },
  {
    id: "gemini-cli",
    name: "Gemini CLI",
    detectCommand: "gemini --version",
    buildArgs: (_model) => [],
    buildStreamArgs: (_model) => [],
    supportsStreaming: false,
    defaultModel: "gemini-cli",
  },
  {
    id: "codex-cli",
    name: "Codex CLI",
    detectCommand: "codex --version",
    // Use --auto-edit instead of --full-auto: auto-edits files but still
    // prompts before running shell commands, reducing the attack surface if
    // a malicious repo manipulates the AI context.
    buildArgs: (_model) => ["--quiet", "--auto-edit"],
    buildStreamArgs: (_model) => ["--quiet", "--auto-edit"],
    supportsStreaming: false,
    defaultModel: "codex-cli",
  },
];

// ── Detection ───────────────────────────────────────────────────────────

export interface DetectedCli {
  id: string;
  name: string;
  version: string;
  defaultModel: string;
}

let _cachedDetectedClis: DetectedCli[] | null = null;

export function clearCliCache(): void {
  _cachedDetectedClis = null;
}

export async function detectInstalledClis(): Promise<DetectedCli[]> {
  if (_cachedDetectedClis) return _cachedDetectedClis;

  const results = await Promise.allSettled(
    CLI_TOOLS.map(async (tool) => {
      const [command, ...args] = tool.detectCommand.split(" ");
      const { stdout } = await execFileAsync(command, args, {
        encoding: "utf-8",
        timeout: 2_000,
      });
      return {
        id: tool.id,
        name: tool.name,
        version: stdout.trim().split("\n")[0].slice(0, 50),
        defaultModel: tool.defaultModel,
      };
    }),
  );

  const detected: DetectedCli[] = results
    .filter((r): r is PromiseFulfilledResult<DetectedCli> => r.status === "fulfilled")
    .map((r) => r.value);

  _cachedDetectedClis = detected;
  return detected;
}

// ── CLI command safety ───────────────────────────────────────────────────

const SAFE_CLI_NAME = /^[a-zA-Z0-9_-]+$/;

export function validateCliCommand(command: string): void {
  if (!SAFE_CLI_NAME.test(command)) {
    throw new Error(`Unsafe CLI command name: ${command}`);
  }
}

// ── CLI command resolver ────────────────────────────────────────────────

export function getCliCommand(toolId: string): string {
  switch (toolId) {
    case "claude-code":
      return "claude";
    case "gemini-cli":
      return "gemini";
    case "codex-cli":
      return "codex";
    default:
      return toolId;
  }
}

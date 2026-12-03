import { tool } from "ai";
import { execFile } from "child_process";
import * as path from "path";
import { z } from "zod";
import { isInsidePath } from "../utils/file-utils.js";

const ALLOWED_COMMANDS = new Set([
  "eslint",
  "tsc",
  "npm",
  "bun",
  "yarn",
  "pnpm",
  "node",
  "cat",
  "wc",
  "head",
  "tail",
  "depcheck",
  "license-checker",
  "madge",
]);

const ALLOWED_SUBCOMMANDS: Record<string, Set<string>> = {
  npm: new Set(["audit", "ls", "list", "outdated", "pack", "explain"]),
  yarn: new Set(["audit", "list", "outdated", "info", "why"]),
  pnpm: new Set(["audit", "ls", "list", "outdated", "pack", "explain"]),
  bun: new Set(["pm"]),
};

interface ExecError extends Error {
  stdout?: string;
  stderr?: string;
  code?: number | null;
}

const FILE_READING_COMMANDS = new Set(["cat", "head", "tail", "wc"]);

export function isCommandAllowed(command: string, projectRoot: string): boolean {
  // Block dangerous shell metacharacters
  if (/[;&|`$\n\r><()%]/.test(command) || command.includes("..")) {
    return false;
  }

  const parts = command.trim().split(/\s+/);
  const base = parts[0];

  if (!ALLOWED_COMMANDS.has(base)) return false;

  const subcommands = ALLOWED_SUBCOMMANDS[base];
  if (subcommands) {
    if (parts.length <= 1) return false; // Require a subcommand
    return subcommands.has(parts[1]);
  }

  // eslint: block --init and --fix (write operations)
  if (base === "eslint") {
    for (const arg of parts.slice(1)) {
      if (
        arg === "--init" ||
        arg === "--fix" ||
        arg === "--config" ||
        arg === "-c" ||
        arg === "--rulesdir" ||
        arg === "--resolve-plugins-relative-to"
      )
        return false;
    }
  }

  // tsc: only allow with --noEmit
  if (base === "tsc") {
    if (!parts.includes("--noEmit")) return false;
  }

  // node: only allow --version
  if (base === "node") {
    if (parts.length !== 2 || parts[1] !== "--version") return false;
  }

  // Validate paths for file-reading commands (cat, head, tail)
  if (FILE_READING_COMMANDS.has(base)) {
    const fileArgs = parts.slice(1).filter((a) => !a.startsWith("-"));
    if (fileArgs.length === 0) return false;
    for (const filePath of fileArgs) {
      const resolved = path.resolve(projectRoot, filePath);
      if (!isInsidePath(resolved, projectRoot)) return false;
    }
  }

  return true;
}

export function createRunCommandTool(projectRoot: string) {
  return tool({
    description:
      "Run an allowed shell command in the project directory. Only safe, read-only commands are permitted (eslint, tsc --noEmit, npm audit, etc.).",
    inputSchema: z.object({
      command: z.string().describe("The shell command to execute"),
    }),
    execute: async ({ command }) => {
      if (!isCommandAllowed(command, projectRoot)) {
        return {
          error: `Command not allowed. Allowed base commands: ${Array.from(ALLOWED_COMMANDS).join(", ")}`,
        };
      }

      // Block dangerous patterns (defense-in-depth, also checked in isCommandAllowed)
      if (/[;&|`$\n\r><()%]/.test(command) || command.includes("..")) {
        return {
          error:
            "Command contains disallowed characters (;, &, |, `, $, \\n, \\r, >, <, (, ), %, ..)",
        };
      }

      try {
        const parts = command.trim().split(/\s+/);
        const base = parts[0];
        const args = parts.slice(1);

        const { stdout, stderr } = await new Promise<{ stdout: string; stderr: string }>(
          (resolve, reject) => {
            execFile(
              base,
              args,
              {
                cwd: projectRoot,
                encoding: "utf-8",
                timeout: 30_000,
                maxBuffer: 1024 * 1024,
              },
              (error, stdout, stderr) => {
                if (error) {
                  // Attach stdout/stderr to the error for the catch block
                  (error as ExecError).stdout = stdout;
                  (error as ExecError).stderr = stderr;
                  reject(error);
                } else {
                  resolve({ stdout, stderr });
                }
              },
            );
          },
        );

        return {
          stdout: stdout.slice(0, 10_000),
          truncated: stdout.length > 10_000,
          exitCode: 0,
        };
      } catch (err: unknown) {
        if (err && typeof err === "object" && "stdout" in err) {
          const execErr = err as {
            stdout: string;
            stderr: string;
            code: number | null;
          };
          return {
            stdout: (execErr.stdout || "").slice(0, 5000),
            stderr: (execErr.stderr || "").slice(0, 5000),
            exitCode: execErr.code ?? 1,
          };
        }
        const msg = err instanceof Error ? err.message : String(err);
        return { error: `Command failed: ${msg}` };
      }
    },
  });
}

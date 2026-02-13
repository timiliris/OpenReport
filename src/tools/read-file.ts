import { tool } from "ai";
import { z } from "zod";
import * as fs from "fs";
import { resolveAndValidatePath } from "../utils/file-utils.js";

export function createReadFileTool(projectRoot: string) {
  return tool({
    description:
      "Read the contents of a file. Path must be relative to the project root. Can optionally read a specific range of lines.",
    inputSchema: z.object({
      path: z.string().describe("Relative file path from project root"),
      maxLines: z
        .number()
        .optional()
        .describe("Maximum number of lines to read (default: 500)"),
      startLine: z
        .number()
        .optional()
        .describe("Line number to start reading from (1-indexed)"),
    }),
    execute: async ({ path: filePath, maxLines = 500, startLine = 1 }) => {
      const resolved = resolveAndValidatePath(projectRoot, filePath);
      if (!resolved) {
        return { error: "Path is outside project root" };
      }

      try {
        const stat = await fs.promises.stat(resolved);
        if (stat.isDirectory()) {
          return { error: "Path is a directory, not a file" };
        }

        const content = await fs.promises.readFile(resolved, "utf-8");
        const lines = content.split("\n");
        const start = Math.max(0, startLine - 1);
        const end = Math.min(lines.length, start + maxLines);
        const selectedLines = lines.slice(start, end);

        return {
          content: selectedLines.join("\n"),
          totalLines: lines.length,
          readFrom: start + 1,
          readTo: end,
          truncated: end < lines.length,
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { error: `Failed to read file: ${msg}` };
      }
    },
  });
}

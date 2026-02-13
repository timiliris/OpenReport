import { tool } from "ai";
import { z } from "zod";
import { filterIgnoredFiles } from "./shared-ignore.js";

export function createGlobTool(projectRoot: string) {
  return tool({
    description:
      "Find files matching a glob pattern within the project. Returns up to 200 matching file paths.",
    inputSchema: z.object({
      pattern: z
        .string()
        .describe(
          'Glob pattern (e.g., "**/*.ts", "src/**/*.tsx", "*.json")'
        ),
      ignore: z
        .array(z.string())
        .optional()
        .describe("Additional patterns to ignore"),
    }),
    execute: async ({ pattern, ignore: extraIgnore = [] }) => {
      try {
        // Block path traversal attempts
        if (pattern.includes("..")) {
          return { error: "Glob pattern must not contain '..' (path traversal)." };
        }

        const glob = new Bun.Glob(pattern);
        const allFiles: string[] = [];
        for await (const f of glob.scan({ cwd: projectRoot, dot: false })) {
          allFiles.push(f);
        }

        const files = await filterIgnoredFiles(allFiles, projectRoot, extraIgnore);

        const limited = files.slice(0, 200);

        return {
          files: limited,
          totalMatches: files.length,
          truncated: files.length > 200,
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { error: `Glob failed: ${msg}` };
      }
    },
  });
}

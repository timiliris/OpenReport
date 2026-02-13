import { tool } from "ai";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { resolveAndValidatePath } from "../utils/file-utils.js";
import { debugLog } from "../utils/debug.js";

export function createListDirectoryTool(projectRoot: string) {
  return tool({
    description:
      "List the contents of a directory relative to the project root. Shows files and subdirectories with basic metadata.",
    inputSchema: z.object({
      path: z
        .string()
        .default(".")
        .describe("Relative directory path (default: project root)"),
    }),
    execute: async ({ path: dirPath }) => {
      const resolved = resolveAndValidatePath(projectRoot, dirPath);
      if (!resolved) {
        return { error: "Path is outside project root" };
      }

      try {
        const entries = await fs.promises.readdir(resolved, { withFileTypes: true });
        const items: Array<{ name: string; type: "directory" | "file"; size?: number }> = [];
        for (const entry of entries) {
          if (entry.name.startsWith(".") && entry.name !== ".env.example") continue;
          const fullPath = path.join(resolved, entry.name);
          const isDir = entry.isDirectory();
          let size: number | undefined;
          if (!isDir) {
            try {
              size = (await fs.promises.stat(fullPath)).size;
            } catch (e) {
              debugLog("listDir:stat", e);
            }
          }
          items.push({
            name: entry.name,
            type: isDir ? "directory" : "file",
            size,
          });
        }
        items.sort((a, b) => {
          if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
          return a.name.localeCompare(b.name);
        });

        return { path: dirPath, entries: items };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { error: `Failed to list directory: ${msg}` };
      }
    },
  });
}

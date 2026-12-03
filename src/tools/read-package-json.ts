import { tool } from "ai";
import * as fs from "fs";
import { z } from "zod";
import { resolveAndValidatePath } from "../utils/file-utils.js";

export function createReadPackageJsonTool(projectRoot: string) {
  return tool({
    description:
      "Read and parse a package.json (or similar manifest) file. Returns structured data about dependencies, scripts, and metadata.",
    inputSchema: z.object({
      path: z
        .string()
        .default("package.json")
        .describe("Relative path to manifest file (default: package.json)"),
    }),
    execute: async ({ path: filePath }) => {
      const resolved = resolveAndValidatePath(projectRoot, filePath);
      if (!resolved) {
        return { error: "Path is outside project root" };
      }

      try {
        const content = await fs.promises.readFile(resolved, "utf-8");
        const parsed = JSON.parse(content);

        return {
          name: parsed.name,
          version: parsed.version,
          description: parsed.description,
          main: parsed.main,
          type: parsed.type,
          scripts: parsed.scripts || {},
          dependencies: parsed.dependencies || {},
          devDependencies: parsed.devDependencies || {},
          peerDependencies: parsed.peerDependencies || {},
          engines: parsed.engines,
          workspaces: parsed.workspaces,
          dependencyCount:
            Object.keys(parsed.dependencies || {}).length +
            Object.keys(parsed.devDependencies || {}).length,
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { error: `Failed to read manifest: ${msg}` };
      }
    },
  });
}

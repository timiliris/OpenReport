import { tool } from "ai";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { debugLog } from "../utils/debug.js";
import { filterIgnoredFiles } from "./shared-ignore.js";

/** Maximum allowed regex pattern length to reject overly complex patterns. */
const MAX_PATTERN_LENGTH = 200;

/** Maximum total matches to process across all files. */
const MAX_TOTAL_MATCHES = 1000;

/**
 * Check if a regex pattern is safe from ReDoS attacks.
 * Rejects patterns with:
 * - Nested quantifiers like (a+)+, (a*)*, (?:a+)+, etc.
 * - Alternation overlap like (a|a)+
 * - Excessive length (> MAX_PATTERN_LENGTH chars)
 */
function isReDoSSafe(pattern: string): boolean {
  // Reject overly complex patterns by length
  if (pattern.length > MAX_PATTERN_LENGTH) {
    return false;
  }

  // Detect nested quantifiers in capturing and non-capturing groups:
  // Matches patterns like (x+)+, (?:x+)+, (x*)+, (?:x+)*, (x{2,})*, etc.
  const nestedQuantifier = /(?:\(\??:?)[^()]*[+*][^()]*\)[+*{]/;
  if (nestedQuantifier.test(pattern)) {
    return false;
  }

  // Detect alternation overlap: (a|a)+, (?:a|a)+ where alternatives are identical
  const altOverlap = /(?:\(\??:?)([^()|]+)\|\1\)[+*{]/;
  if (altOverlap.test(pattern)) {
    return false;
  }

  return true;
}

export function createGrepTool(projectRoot: string) {
  return tool({
    description:
      "Search for a regex pattern in project files. Returns matching lines with file paths and line numbers.",
    inputSchema: z.object({
      pattern: z.string().describe("Regex pattern to search for"),
      filePattern: z
        .string()
        .optional()
        .describe('Glob pattern to filter files (e.g., "**/*.ts")'),
      maxResults: z
        .number()
        .optional()
        .describe("Maximum number of results (default: 50)"),
    }),
    execute: async ({ pattern, filePattern = "**/*", maxResults = 50 }) => {
      try {
        const glob = new Bun.Glob(filePattern);
        const allFiles: string[] = [];
        for await (const f of glob.scan({ cwd: projectRoot, dot: false })) {
          allFiles.push(f);
        }

        const files = await filterIgnoredFiles(allFiles, projectRoot);

        if (!isReDoSSafe(pattern)) {
          return { error: "Regex pattern rejected: nested quantifiers detected (potential ReDoS). Simplify the pattern." };
        }

        let regex: RegExp;
        try {
          regex = new RegExp(pattern, "gi");
        } catch (regexErr: unknown) {
          const msg = regexErr instanceof Error ? regexErr.message : String(regexErr);
          return { error: `Invalid regex pattern: ${msg}` };
        }
        const results: Array<{
          file: string;
          line: number;
          content: string;
        }> = [];

        // Cap maxResults to the global safety limit
        const effectiveMax = Math.min(maxResults, MAX_TOTAL_MATCHES);

        // Process files in parallel batches
        const BATCH_SIZE = 20;
        for (let i = 0; i < files.length; i += BATCH_SIZE) {
          if (results.length >= effectiveMax) break;

          const batch = files.slice(i, i + BATCH_SIZE);
          const batchResults = await Promise.all(
            batch.map(async (file) => {
              const matches: Array<{ file: string; line: number; content: string }> = [];
              try {
                const fullPath = path.join(projectRoot, file);
                const stat = await fs.promises.stat(fullPath);
                if (stat.size > 100_000) return matches;

                const content = await fs.promises.readFile(fullPath, "utf-8");
                const lines = content.split("\n");
                // Create new regex per file to avoid shared lastIndex issues
                const fileRegex = new RegExp(pattern, "gi");

                for (let j = 0; j < lines.length; j++) {
                  try {
                    if (fileRegex.test(lines[j])) {
                      matches.push({
                        file,
                        line: j + 1,
                        content: lines[j].trim().slice(0, 200),
                      });
                    }
                  } catch {
                    // Regex execution error — skip this line
                    break;
                  }
                  fileRegex.lastIndex = 0;
                }
              } catch (e) {
                debugLog("grep:readFile", e);
              }
              return matches;
            })
          );

          for (const fileMatches of batchResults) {
            for (const match of fileMatches) {
              if (results.length >= effectiveMax) break;
              results.push(match);
            }
            if (results.length >= effectiveMax) break;
          }
        }

        return {
          matches: results,
          totalMatches: results.length,
          truncated: results.length >= effectiveMax,
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { error: `Grep failed: ${msg}` };
      }
    },
  });
}

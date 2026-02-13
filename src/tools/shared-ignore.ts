import ignore from "ignore";
import * as path from "path";
import * as fs from "fs";

export const DEFAULT_IGNORE = [
  "node_modules/**",
  ".git/**",
  "dist/**",
  "build/**",
  "coverage/**",
  ".next/**",
  "*.lock",
  "*.map",
];

const DEFAULT_IGNORE_GLOBS = DEFAULT_IGNORE.map((p) => new Bun.Glob(p));

const gitignoreCache = new Map<string, ReturnType<typeof ignore>>();

export async function loadGitignore(projectRoot: string): Promise<ReturnType<typeof ignore>> {
  const cached = gitignoreCache.get(projectRoot);
  if (cached) return cached;

  const ig = ignore();
  try {
    const content = await fs.promises.readFile(path.join(projectRoot, ".gitignore"), "utf-8");
    ig.add(content);
  } catch {
    // No .gitignore, that's fine
  }
  gitignoreCache.set(projectRoot, ig);
  return ig;
}

/**
 * Filter file paths by DEFAULT_IGNORE patterns, gitignore rules, and optional extra patterns.
 * Returns only paths that pass all filters.
 */
export async function filterIgnoredFiles(
  files: string[],
  projectRoot: string,
  extraIgnore: string[] = [],
): Promise<string[]> {
  const ig = await loadGitignore(projectRoot);
  const extraGlobs = extraIgnore.map((p) => new Bun.Glob(p));

  return files.filter((f) => {
    const normalized = f.replace(/\\/g, "/");
    for (const g of DEFAULT_IGNORE_GLOBS) {
      if (g.match(normalized)) return false;
    }
    for (const g of extraGlobs) {
      if (g.match(normalized)) return false;
    }
    if (ig.ignores(normalized)) return false;
    return true;
  });
}

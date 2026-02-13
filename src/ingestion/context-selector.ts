import type { AgentId, FileTreeNode } from "../types/index.js";
import { flattenFileTree } from "./file-tree.js";

type ContextStrategy = (files: FileTreeNode[]) => FileTreeNode[];

// Cache for flattenFileTree: avoids re-flattening the same tree reference
const _flatCache = new WeakMap<FileTreeNode[], FileTreeNode[]>();

function getCachedFlatFileTree(tree: FileTreeNode[]): FileTreeNode[] {
  let result = _flatCache.get(tree);
  if (!result) {
    result = flattenFileTree(tree);
    _flatCache.set(tree, result);
  }
  return result;
}

const CONFIG_PATTERNS = [
  /^package\.json$/,
  /^tsconfig.*\.json$/,
  /^\.eslintrc/,
  /^\.prettierrc/,
  /^next\.config\./,
  /^vite\.config\./,
  /^webpack\.config\./,
  /^nuxt\.config\./,
  /^tailwind\.config\./,
  /^postcss\.config\./,
  /^jest\.config\./,
  /^vitest\.config\./,
  /^babel\.config\./,
  /^docker-compose\./,
  /^Dockerfile$/,
  /^\.env\.example$/,
  /^\.github\//,
  /^\.gitlab-ci/,
  /^Makefile$/,
];

const ENTRY_POINT_PATTERNS = [
  /^src\/index\./,
  /^src\/main\./,
  /^src\/app\./,
  /^src\/App\./,
  /^index\./,
  /^main\./,
  /^app\//,
  /^pages\//,
  /^src\/pages\//,
  /^src\/routes\//,
  /^server\./,
  /^src\/server\./,
];

const SECURITY_PATTERNS = [
  /auth/i,
  /login/i,
  /session/i,
  /password/i,
  /token/i,
  /crypto/i,
  /encrypt/i,
  /middleware/i,
  /cors/i,
  /csrf/i,
  /sanitize/i,
  /validate/i,
  /\.env/,
  /secret/i,
  /permission/i,
  /role/i,
  /guard/i,
  /policy/i,
];

const TEST_PATTERNS = [
  /\.test\./,
  /\.spec\./,
  /\/__tests__\//,
  /\/test\//,
  /\/tests\//,
  /\/spec\//,
  /jest\.config/,
  /vitest\.config/,
  /cypress/,
  /playwright/,
];

const API_PATTERNS = [
  /\/api\//,
  /\/routes\//,
  /\/controllers\//,
  /\/handlers\//,
  /\/endpoints\//,
  /\/resolvers\//,
  /\.controller\./,
  /\.route\./,
  /\.handler\./,
  /swagger/i,
  /openapi/i,
];

const PERFORMANCE_PATTERNS = [
  /cache/i,
  /worker/i,
  /queue/i,
  /pool/i,
  /stream/i,
  /buffer/i,
  /lazy/i,
  /async/i,
  /batch/i,
  /index/i,
  /database/i,
  /query/i,
  /migration/i,
  /orm/i,
];

function matchesAny(filePath: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(filePath));
}

const STRATEGIES: Record<AgentId, ContextStrategy> = {
  "architecture-analyst": (files) => {
    return files.filter(
      (f) =>
        matchesAny(f.path, CONFIG_PATTERNS) ||
        matchesAny(f.path, ENTRY_POINT_PATTERNS) ||
        f.path.includes("src/") ||
        f.path.includes("lib/") ||
        f.path.includes("app/")
    );
  },

  "security-auditor": (files) => {
    return files.filter(
      (f) =>
        matchesAny(f.path, SECURITY_PATTERNS) ||
        matchesAny(f.path, CONFIG_PATTERNS) ||
        matchesAny(f.path, API_PATTERNS) ||
        f.path.includes("middleware")
    );
  },

  "code-quality-reviewer": (files) => {
    // All source code, excluding tests and config
    return files.filter(
      (f) =>
        f.language &&
        !matchesAny(f.path, TEST_PATTERNS) &&
        !f.path.includes("node_modules")
    );
  },

  "dependency-analyzer": (files) => {
    return files.filter(
      (f) =>
        f.name === "package.json" ||
        f.name === "package-lock.json" ||
        f.name === "yarn.lock" ||
        f.name === "bun.lockb" ||
        f.name === "pnpm-lock.yaml" ||
        f.name === "requirements.txt" ||
        f.name === "Pipfile" ||
        f.name === "Gemfile" ||
        f.name === "go.mod" ||
        f.name === "Cargo.toml" ||
        f.name === "pom.xml" ||
        f.name === "build.gradle" ||
        matchesAny(f.path, CONFIG_PATTERNS)
    );
  },

  "performance-analyzer": (files) => {
    return files.filter(
      (f) =>
        matchesAny(f.path, PERFORMANCE_PATTERNS) ||
        matchesAny(f.path, API_PATTERNS) ||
        matchesAny(f.path, ENTRY_POINT_PATTERNS) ||
        (f.language &&
          !matchesAny(f.path, TEST_PATTERNS) &&
          (f.path.includes("src/") || f.path.includes("lib/")))
    );
  },

  "test-coverage-analyst": (files) => {
    return files.filter(
      (f) =>
        matchesAny(f.path, TEST_PATTERNS) ||
        matchesAny(f.path, CONFIG_PATTERNS) ||
        f.path.includes(".github/")
    );
  },

  "api-documentation": (files) => {
    return files.filter(
      (f) =>
        matchesAny(f.path, API_PATTERNS) ||
        matchesAny(f.path, CONFIG_PATTERNS) ||
        f.name.toLowerCase().includes("schema") ||
        f.name.toLowerCase().includes("type") ||
        f.path.includes("middleware")
    );
  },

  "onboarding-guide": (files) => {
    return files.filter(
      (f) =>
        matchesAny(f.path, CONFIG_PATTERNS) ||
        matchesAny(f.path, ENTRY_POINT_PATTERNS) ||
        f.name.toLowerCase() === "readme.md" ||
        f.name.toLowerCase() === "contributing.md" ||
        f.name.toLowerCase() === "changelog.md" ||
        f.path.includes("docs/") ||
        f.path.includes(".github/")
    );
  },

  "todo-generator": () => [],
};

export function selectContextForAgent(
  agentId: AgentId,
  fileTree: FileTreeNode[]
): FileTreeNode[] {
  const allFiles = getCachedFlatFileTree(fileTree);
  const strategy = STRATEGIES[agentId];

  if (!strategy) return allFiles;

  const selected = strategy(allFiles);

  // If too few files selected, fall back to all source files
  if (selected.length < 3) {
    return allFiles.filter((f) => f.language);
  }

  return selected;
}

export function getRelevantFilePaths(
  agentId: AgentId,
  fileTree: FileTreeNode[]
): string[] {
  return selectContextForAgent(agentId, fileTree).map((f) => f.path);
}

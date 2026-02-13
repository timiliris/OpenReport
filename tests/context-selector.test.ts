import { describe, test, expect } from "bun:test";
import { selectContextForAgent, getRelevantFilePaths } from "../src/ingestion/context-selector.js";
import type { FileTreeNode, AgentId } from "../src/types/index.js";

// ── Helpers ──────────────────────────────────────────────────────────────

function makeFile(filePath: string, language?: string): FileTreeNode {
  const name = filePath.split("/").pop() || filePath;
  return {
    name,
    path: filePath,
    type: "file",
    language,
    size: 1000,
  };
}

function makeDir(dirPath: string, children: FileTreeNode[] = []): FileTreeNode {
  const name = dirPath.split("/").pop() || dirPath;
  return {
    name,
    path: dirPath,
    type: "directory",
    children,
  };
}

// A realistic file tree for testing
function createSampleTree(): FileTreeNode[] {
  return [
    makeDir("src", [
      makeFile("src/index.ts", "typescript"),
      makeFile("src/app.ts", "typescript"),
      makeFile("src/server.ts", "typescript"),
      makeDir("src/auth", [
        makeFile("src/auth/login.ts", "typescript"),
        makeFile("src/auth/session.ts", "typescript"),
      ]),
      makeDir("src/api", [
        makeFile("src/api/routes.ts", "typescript"),
        makeFile("src/api/controllers.ts", "typescript"),
      ]),
      makeDir("src/utils", [
        makeFile("src/utils/cache.ts", "typescript"),
        makeFile("src/utils/helpers.ts", "typescript"),
      ]),
    ]),
    makeDir("tests", [
      makeFile("tests/auth.test.ts", "typescript"),
      makeFile("tests/api.test.ts", "typescript"),
    ]),
    makeFile("package.json", "json"),
    makeFile("tsconfig.json", "json"),
    makeFile("vite.config.ts", "typescript"),
    makeFile("README.md", "markdown"),
    makeFile(".github/workflows/ci.yml", "yaml"),
  ];
}

// ── Tests ────────────────────────────────────────────────────────────────

describe("selectContextForAgent", () => {
  describe("architecture-analyst", () => {
    test("returns config files and source files", () => {
      const tree = createSampleTree();
      const result = selectContextForAgent("architecture-analyst", tree);
      const paths = result.map((f) => f.path);
      expect(paths).toContain("package.json");
      expect(paths).toContain("tsconfig.json");
      expect(paths).toContain("src/index.ts");
      expect(paths).toContain("src/app.ts");
    });
  });

  describe("security-auditor", () => {
    test("returns security-related and API files", () => {
      const tree = createSampleTree();
      const result = selectContextForAgent("security-auditor", tree);
      const paths = result.map((f) => f.path);
      expect(paths).toContain("src/auth/login.ts");
      expect(paths).toContain("src/auth/session.ts");
      expect(paths).toContain("src/api/routes.ts");
      expect(paths).toContain("package.json");
    });
  });

  describe("code-quality-reviewer", () => {
    test("returns source code but not tests", () => {
      const tree = createSampleTree();
      const result = selectContextForAgent("code-quality-reviewer", tree);
      const paths = result.map((f) => f.path);
      // Should include source files
      expect(paths).toContain("src/index.ts");
      // Should NOT include test files
      expect(paths).not.toContain("tests/auth.test.ts");
      expect(paths).not.toContain("tests/api.test.ts");
    });
  });

  describe("dependency-analyzer", () => {
    test("returns package files and config", () => {
      const tree = createSampleTree();
      const result = selectContextForAgent("dependency-analyzer", tree);
      const paths = result.map((f) => f.path);
      expect(paths).toContain("package.json");
      expect(paths).toContain("tsconfig.json");
    });
  });

  describe("performance-analyzer", () => {
    test("returns performance-related files", () => {
      const tree = createSampleTree();
      const result = selectContextForAgent("performance-analyzer", tree);
      const paths = result.map((f) => f.path);
      // cache.ts matches PERFORMANCE_PATTERNS
      expect(paths).toContain("src/utils/cache.ts");
      // API routes are performance-relevant
      expect(paths).toContain("src/api/routes.ts");
    });
  });

  describe("test-coverage-analyst", () => {
    test("returns test files and config", () => {
      const tree = createSampleTree();
      const result = selectContextForAgent("test-coverage-analyst", tree);
      const paths = result.map((f) => f.path);
      expect(paths).toContain("tests/auth.test.ts");
      expect(paths).toContain("tests/api.test.ts");
      expect(paths).toContain("package.json");
    });
  });

  describe("onboarding-guide", () => {
    test("returns config, entry points, docs", () => {
      const tree = createSampleTree();
      const result = selectContextForAgent("onboarding-guide", tree);
      const paths = result.map((f) => f.path);
      expect(paths).toContain("package.json");
      expect(paths).toContain("README.md");
      expect(paths).toContain("src/index.ts");
    });
  });

  describe("empty file tree handling", () => {
    test("returns empty array for empty tree", () => {
      const result = selectContextForAgent("architecture-analyst", []);
      expect(result).toEqual([]);
    });

    test("falls back to all source files when strategy returns too few", () => {
      // A tree where security patterns match very few files
      const tree: FileTreeNode[] = [
        makeDir("src", [
          makeFile("src/utils.ts", "typescript"),
          makeFile("src/helpers.ts", "typescript"),
          makeFile("src/main.ts", "typescript"),
        ]),
        makeFile("package.json", "json"),
      ];

      // security-auditor with no security files should fall back
      // since only package.json would match (< 3 files)
      const result = selectContextForAgent("security-auditor", tree);
      // Should fall back to all files with a language
      expect(result.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe("cache behavior", () => {
    test("same tree reference returns consistent results", () => {
      const tree = createSampleTree();
      const result1 = selectContextForAgent("architecture-analyst", tree);
      const result2 = selectContextForAgent("security-auditor", tree);
      // Both should work correctly (cache is shared for the flat tree)
      expect(result1.length).toBeGreaterThan(0);
      expect(result2.length).toBeGreaterThan(0);

      // Re-calling with same tree should give same results
      const result3 = selectContextForAgent("architecture-analyst", tree);
      expect(result3.map((f) => f.path)).toEqual(result1.map((f) => f.path));
    });

    test("different tree references produce fresh results", () => {
      const tree1 = createSampleTree();
      const result1 = selectContextForAgent("architecture-analyst", tree1);

      // Create a different tree
      const tree2: FileTreeNode[] = [
        makeFile("go.mod", undefined),
        makeDir("cmd", [
          makeFile("cmd/main.go", "go"),
        ]),
      ];
      const result2 = selectContextForAgent("architecture-analyst", tree2);
      // Different tree should produce different results
      expect(result2.map((f) => f.path)).not.toEqual(result1.map((f) => f.path));
    });
  });
});

describe("getRelevantFilePaths", () => {
  test("returns string paths from selectContextForAgent", () => {
    const tree = createSampleTree();
    const paths = getRelevantFilePaths("architecture-analyst", tree);
    expect(paths.every((p) => typeof p === "string")).toBe(true);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths).toContain("package.json");
  });
});

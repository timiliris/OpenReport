import { describe, test, expect } from "bun:test";
import {
  buildContextInfo,
  buildFileContentBlock,
  type SharedContext,
} from "../src/pipeline/context.js";
import type { ProjectClassification } from "../src/types/index.js";

// ── Helper ──────────────────────────────────────────────────────────────

function makeClassification(overrides: Partial<ProjectClassification> = {}): ProjectClassification {
  return {
    language: "typescript",
    framework: "react",
    projectType: "web-app",
    buildTool: "vite",
    packageManager: "npm",
    hasTests: true,
    hasCI: false,
    hasDocker: false,
    testFramework: "jest",
    linter: "eslint",
    ...overrides,
  };
}

function makeSharedContext(fileContents: Map<string, string>): SharedContext {
  return {
    classification: makeClassification(),
    fileTreeString: "",
    fileTree: [],
    fileContents,
    contextInfo: "",
    orchestratorAnalysis: "",
  };
}

// ── buildContextInfo ────────────────────────────────────────────────────

describe("buildContextInfo", () => {
  const classification = makeClassification();
  const fileTree = "└── src\n    └── index.ts";
  const relevantFiles = ["src/index.ts", "src/app.tsx"];

  test("includes language in output", () => {
    const result = buildContextInfo(classification, fileTree, relevantFiles);
    expect(result).toContain("Language: typescript");
  });

  test("includes framework", () => {
    const result = buildContextInfo(classification, fileTree, relevantFiles);
    expect(result).toContain("Framework: react");
  });

  test("includes 'none' when framework is null", () => {
    const noFramework = makeClassification({ framework: null });
    const result = buildContextInfo(noFramework, fileTree, relevantFiles);
    expect(result).toContain("Framework: none");
  });

  test("includes project type", () => {
    const result = buildContextInfo(classification, fileTree, relevantFiles);
    expect(result).toContain("Type: web-app");
  });

  test("includes file tree string", () => {
    const result = buildContextInfo(classification, fileTree, relevantFiles);
    expect(result).toContain("└── src");
    expect(result).toContain("└── index.ts");
  });

  test("includes relevant file list", () => {
    const result = buildContextInfo(classification, fileTree, relevantFiles);
    expect(result).toContain("src/index.ts");
    expect(result).toContain("src/app.tsx");
  });

  test("limits to 50 relevant files", () => {
    const manyFiles = Array.from({ length: 100 }, (_, i) => `file-${i}.ts`);
    const result = buildContextInfo(classification, fileTree, manyFiles);
    expect(result).toContain("file-49.ts");
    expect(result).not.toContain("file-50.ts");
  });
});

// ── buildFileContentBlock ───────────────────────────────────────────────

describe("buildFileContentBlock", () => {
  test("returns empty string when no matching files", () => {
    const ctx = makeSharedContext(new Map());
    const result = buildFileContentBlock(ctx, ["nonexistent.ts"]);
    expect(result).toBe("");
  });

  test("returns empty string for empty path list", () => {
    const ctx = makeSharedContext(new Map([["src/a.ts", "content"]]));
    const result = buildFileContentBlock(ctx, []);
    expect(result).toBe("");
  });

  test("includes file content for matching paths", () => {
    const contents = new Map([
      ["src/index.ts", "console.log('hello');"],
    ]);
    const ctx = makeSharedContext(contents);
    const result = buildFileContentBlock(ctx, ["src/index.ts"]);
    expect(result).toContain("console.log('hello');");
  });

  test("wraps content in code blocks", () => {
    const contents = new Map([
      ["src/index.ts", "const x = 1;"],
    ]);
    const ctx = makeSharedContext(contents);
    const result = buildFileContentBlock(ctx, ["src/index.ts"]);
    expect(result).toContain("```");
    expect(result).toContain("const x = 1;");
  });

  test("includes count of files in header", () => {
    const contents = new Map([
      ["a.ts", "a"],
      ["b.ts", "b"],
    ]);
    const ctx = makeSharedContext(contents);
    const result = buildFileContentBlock(ctx, ["a.ts", "b.ts"]);
    expect(result).toContain("2 files");
  });

  test("includes IMPORTANT pre-loaded notice", () => {
    const contents = new Map([
      ["a.ts", "code"],
    ]);
    const ctx = makeSharedContext(contents);
    const result = buildFileContentBlock(ctx, ["a.ts"]);
    expect(result).toContain("IMPORTANT");
    expect(result).toContain("already been read");
  });

  test("includes file path as heading", () => {
    const contents = new Map([
      ["src/utils/helper.ts", "export function helper() {}"],
    ]);
    const ctx = makeSharedContext(contents);
    const result = buildFileContentBlock(ctx, ["src/utils/helper.ts"]);
    expect(result).toContain("### src/utils/helper.ts");
  });

  test("skips files not in shared context", () => {
    const contents = new Map([
      ["a.ts", "content a"],
    ]);
    const ctx = makeSharedContext(contents);
    const result = buildFileContentBlock(ctx, ["a.ts", "missing.ts"]);
    expect(result).toContain("1 files");
    expect(result).toContain("content a");
    expect(result).not.toContain("missing.ts");
  });
});

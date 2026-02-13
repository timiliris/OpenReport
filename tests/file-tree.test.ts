import { describe, test, expect } from "bun:test";
import {
  detectLanguage,
  fileTreeToString,
  flattenFileTree,
} from "../src/ingestion/file-tree.js";
import type { FileTreeNode } from "../src/types/index.js";

// ── detectLanguage ──────────────────────────────────────────────────────

describe("detectLanguage", () => {
  test("maps .ts to typescript", () => {
    expect(detectLanguage("src/index.ts")).toBe("typescript");
  });

  test("maps .tsx to typescript", () => {
    expect(detectLanguage("components/App.tsx")).toBe("typescript");
  });

  test("maps .js to javascript", () => {
    expect(detectLanguage("lib/util.js")).toBe("javascript");
  });

  test("maps .py to python", () => {
    expect(detectLanguage("main.py")).toBe("python");
  });

  test("maps .go to go", () => {
    expect(detectLanguage("cmd/server.go")).toBe("go");
  });

  test("maps .rs to rust", () => {
    expect(detectLanguage("src/main.rs")).toBe("rust");
  });

  test("maps .css to css", () => {
    expect(detectLanguage("styles/app.css")).toBe("css");
  });

  test("handles Dockerfile", () => {
    expect(detectLanguage("Dockerfile")).toBe("docker");
  });

  test("handles Makefile", () => {
    expect(detectLanguage("Makefile")).toBe("make");
  });

  test("returns undefined for unknown extensions", () => {
    expect(detectLanguage("file.xyz")).toBeUndefined();
    expect(detectLanguage("README")).toBeUndefined();
  });

  test("case-insensitive extension matching", () => {
    expect(detectLanguage("file.TS")).toBe("typescript");
    expect(detectLanguage("file.Py")).toBe("python");
    expect(detectLanguage("file.JS")).toBe("javascript");
  });

  test("maps .dockerfile to docker", () => {
    expect(detectLanguage("app.dockerfile")).toBe("docker");
  });
});

// ── fileTreeToString ────────────────────────────────────────────────────

describe("fileTreeToString", () => {
  test("empty tree returns empty string", () => {
    expect(fileTreeToString([])).toBe("");
  });

  test("single file uses connector", () => {
    const tree: FileTreeNode[] = [
      { name: "index.ts", path: "index.ts", type: "file" },
    ];
    const result = fileTreeToString(tree);
    expect(result).toContain("└── index.ts");
  });

  test("two files: first uses branching connector, last uses end connector", () => {
    const tree: FileTreeNode[] = [
      { name: "a.ts", path: "a.ts", type: "file" },
      { name: "b.ts", path: "b.ts", type: "file" },
    ];
    const result = fileTreeToString(tree);
    expect(result).toContain("├── a.ts");
    expect(result).toContain("└── b.ts");
  });

  test("directory with children uses proper indentation", () => {
    const tree: FileTreeNode[] = [
      {
        name: "src",
        path: "src",
        type: "directory",
        children: [
          { name: "index.ts", path: "src/index.ts", type: "file" },
        ],
      },
    ];
    const result = fileTreeToString(tree);
    expect(result).toContain("└── src");
    expect(result).toContain("    └── index.ts");
  });

  test("large files show size info", () => {
    const tree: FileTreeNode[] = [
      { name: "big.js", path: "big.js", type: "file", size: 102400, isLarge: true },
    ];
    const result = fileTreeToString(tree);
    expect(result).toContain("100.0KB");
  });

  test("non-large files do not show size info", () => {
    const tree: FileTreeNode[] = [
      { name: "small.js", path: "small.js", type: "file", size: 500, isLarge: false },
    ];
    const result = fileTreeToString(tree);
    expect(result).not.toContain("KB");
  });
});

// ── flattenFileTree ─────────────────────────────────────────────────────

describe("flattenFileTree", () => {
  test("empty tree returns empty array", () => {
    expect(flattenFileTree([])).toEqual([]);
  });

  test("flattens nested files", () => {
    const tree: FileTreeNode[] = [
      {
        name: "src",
        path: "src",
        type: "directory",
        children: [
          { name: "a.ts", path: "src/a.ts", type: "file" },
          {
            name: "utils",
            path: "src/utils",
            type: "directory",
            children: [
              { name: "b.ts", path: "src/utils/b.ts", type: "file" },
            ],
          },
        ],
      },
      { name: "c.ts", path: "c.ts", type: "file" },
    ];
    const flat = flattenFileTree(tree);
    expect(flat).toHaveLength(3);
    expect(flat.map((f) => f.path)).toEqual(["src/a.ts", "src/utils/b.ts", "c.ts"]);
  });

  test("only includes files, not directories", () => {
    const tree: FileTreeNode[] = [
      {
        name: "src",
        path: "src",
        type: "directory",
        children: [
          { name: "index.ts", path: "src/index.ts", type: "file" },
        ],
      },
    ];
    const flat = flattenFileTree(tree);
    expect(flat).toHaveLength(1);
    expect(flat[0].type).toBe("file");
    expect(flat[0].name).toBe("index.ts");
  });

  test("preserves all file properties", () => {
    const tree: FileTreeNode[] = [
      {
        name: "big.ts",
        path: "big.ts",
        type: "file",
        language: "typescript",
        size: 60000,
        isLarge: true,
      },
    ];
    const flat = flattenFileTree(tree);
    expect(flat[0].language).toBe("typescript");
    expect(flat[0].size).toBe(60000);
    expect(flat[0].isLarge).toBe(true);
  });
});

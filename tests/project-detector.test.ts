import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { detectProject } from "../src/utils/project-detector.js";

// ── Helpers ──────────────────────────────────────────────────────────────

let tmpDir: string;

function createTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "openreport-test-"));
}

function writeFile(relativePath: string, content: string = "") {
  const fullPath = path.join(tmpDir, relativePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, "utf-8");
}

function writeJson(relativePath: string, data: unknown) {
  writeFile(relativePath, JSON.stringify(data, null, 2));
}

beforeEach(() => {
  tmpDir = createTmpDir();
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

// ── Tests ────────────────────────────────────────────────────────────────

describe("detectProject", () => {
  describe("language detection", () => {
    test("detects TypeScript projects via tsconfig.json", async () => {
      writeFile("tsconfig.json", "{}");
      writeJson("package.json", { name: "test" });
      const result = await detectProject(tmpDir);
      expect(result.language).toBe("typescript");
    });

    test("detects TypeScript projects via tsconfig.base.json", async () => {
      writeFile("tsconfig.base.json", "{}");
      writeJson("package.json", { name: "test" });
      const result = await detectProject(tmpDir);
      expect(result.language).toBe("typescript");
    });

    test("detects JavaScript projects via package.json only", async () => {
      writeJson("package.json", { name: "test" });
      const result = await detectProject(tmpDir);
      expect(result.language).toBe("javascript");
    });

    test("detects Python projects via requirements.txt", async () => {
      writeFile("requirements.txt", "flask==2.0\n");
      const result = await detectProject(tmpDir);
      expect(result.language).toBe("python");
    });

    test("detects Go projects via go.mod", async () => {
      writeFile("go.mod", "module example.com/test\n");
      const result = await detectProject(tmpDir);
      expect(result.language).toBe("go");
    });

    test("detects Rust projects via Cargo.toml", async () => {
      writeFile("Cargo.toml", "[package]\nname = \"test\"\n");
      const result = await detectProject(tmpDir);
      expect(result.language).toBe("rust");
    });

    test("returns 'unknown' for empty directory", async () => {
      const result = await detectProject(tmpDir);
      expect(result.language).toBe("unknown");
    });
  });

  describe("framework detection", () => {
    test("detects React framework", async () => {
      writeJson("package.json", {
        name: "test",
        dependencies: { react: "^18.0.0", "react-dom": "^18.0.0" },
      });
      const result = await detectProject(tmpDir);
      expect(result.framework).toBe("React");
    });

    test("detects Next.js framework (prioritized over React)", async () => {
      writeJson("package.json", {
        name: "test",
        dependencies: { react: "^18.0.0", next: "^14.0.0" },
      });
      const result = await detectProject(tmpDir);
      expect(result.framework).toBe("Next.js");
    });

    test("detects Vue framework", async () => {
      writeJson("package.json", {
        name: "test",
        dependencies: { vue: "^3.0.0" },
      });
      const result = await detectProject(tmpDir);
      expect(result.framework).toBe("Vue");
    });

    test("detects Express framework", async () => {
      writeJson("package.json", {
        name: "test",
        dependencies: { express: "^4.0.0" },
      });
      const result = await detectProject(tmpDir);
      expect(result.framework).toBe("Express");
    });

    test("returns null when no framework detected", async () => {
      writeJson("package.json", { name: "test", dependencies: {} });
      const result = await detectProject(tmpDir);
      expect(result.framework).toBeNull();
    });
  });

  describe("package manager detection", () => {
    test("detects npm via package-lock.json", async () => {
      writeJson("package.json", { name: "test" });
      writeFile("package-lock.json", "{}");
      const result = await detectProject(tmpDir);
      expect(result.packageManager).toBe("npm");
    });

    test("detects yarn via yarn.lock", async () => {
      writeJson("package.json", { name: "test" });
      writeFile("yarn.lock", "");
      const result = await detectProject(tmpDir);
      expect(result.packageManager).toBe("yarn");
    });

    test("detects pnpm via pnpm-lock.yaml", async () => {
      writeJson("package.json", { name: "test" });
      writeFile("pnpm-lock.yaml", "");
      const result = await detectProject(tmpDir);
      expect(result.packageManager).toBe("pnpm");
    });

    test("detects bun via bun.lockb", async () => {
      writeJson("package.json", { name: "test" });
      writeFile("bun.lockb", "");
      const result = await detectProject(tmpDir);
      expect(result.packageManager).toBe("bun");
    });

    test("falls back to npm when only package.json exists", async () => {
      writeJson("package.json", { name: "test" });
      const result = await detectProject(tmpDir);
      expect(result.packageManager).toBe("npm");
    });

    test("returns null when no package.json or lockfile", async () => {
      const result = await detectProject(tmpDir);
      expect(result.packageManager).toBeNull();
    });
  });

  describe("project type detection", () => {
    test("detects monorepo via turbo.json", async () => {
      writeJson("package.json", { name: "test" });
      writeFile("turbo.json", "{}");
      const result = await detectProject(tmpDir);
      expect(result.projectType).toBe("monorepo");
    });

    test("detects CLI project via bin field", async () => {
      writeJson("package.json", {
        name: "test",
        bin: { test: "./bin/test.js" },
      });
      const result = await detectProject(tmpDir);
      expect(result.projectType).toBe("cli");
    });

    test("detects web-app for React projects", async () => {
      writeJson("package.json", {
        name: "test",
        dependencies: { react: "^18.0.0" },
      });
      const result = await detectProject(tmpDir);
      expect(result.projectType).toBe("web-app");
    });

    test("detects library via main field", async () => {
      writeJson("package.json", {
        name: "test",
        main: "./dist/index.js",
      });
      const result = await detectProject(tmpDir);
      expect(result.projectType).toBe("library");
    });
  });

  describe("sensible defaults for unknown projects", () => {
    test("returns complete classification for empty directory", async () => {
      const result = await detectProject(tmpDir);
      expect(result.language).toBe("unknown");
      expect(result.framework).toBeNull();
      expect(result.projectType).toBe("other");
      expect(result.packageManager).toBeNull();
      expect(result.buildTool).toBeNull();
      expect(result.testFramework).toBeNull();
      expect(result.linter).toBeNull();
      expect(result.hasTests).toBe(false);
      expect(result.hasCI).toBe(false);
      expect(result.hasDocker).toBe(false);
    });
  });

  describe("additional detection features", () => {
    test("detects test framework (vitest)", async () => {
      writeJson("package.json", {
        name: "test",
        devDependencies: { vitest: "^1.0.0" },
      });
      const result = await detectProject(tmpDir);
      expect(result.testFramework).toBe("vitest");
      expect(result.hasTests).toBe(true);
    });

    test("detects CI via .github/workflows", async () => {
      writeJson("package.json", { name: "test" });
      writeFile(".github/workflows/ci.yml", "name: CI\n");
      const result = await detectProject(tmpDir);
      expect(result.hasCI).toBe(true);
    });

    test("detects Docker via Dockerfile", async () => {
      writeFile("Dockerfile", "FROM node:20\n");
      const result = await detectProject(tmpDir);
      expect(result.hasDocker).toBe(true);
    });

    test("detects build tool (vite)", async () => {
      writeJson("package.json", {
        name: "test",
        devDependencies: { vite: "^5.0.0" },
      });
      const result = await detectProject(tmpDir);
      expect(result.buildTool).toBe("vite");
    });

    test("detects linter (eslint)", async () => {
      writeJson("package.json", {
        name: "test",
        devDependencies: { eslint: "^8.0.0" },
      });
      const result = await detectProject(tmpDir);
      expect(result.linter).toBe("eslint");
    });
  });
});

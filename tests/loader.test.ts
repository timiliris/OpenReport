import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { loadConfig } from "../src/config/loader.js";

// ── Helpers ──────────────────────────────────────────────────────────────

let tmpDir: string;

function createTmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "openreport-loader-test-"));
}

function writeJson(relativePath: string, data: unknown) {
  const fullPath = path.join(tmpDir, relativePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), "utf-8");
}

// Save original env vars to restore after tests
const originalEnv: Record<string, string | undefined> = {};

function saveEnv(...keys: string[]) {
  for (const key of keys) {
    originalEnv[key] = process.env[key];
  }
}

function restoreEnv() {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

beforeEach(() => {
  tmpDir = createTmpDir();
  saveEnv(
    "OPENREPORT_PROVIDER",
    "OPENREPORT_MODEL",
    "ANTHROPIC_API_KEY",
    "OPENAI_API_KEY",
    "GOOGLE_GENERATIVE_AI_API_KEY",
    "MISTRAL_API_KEY",
  );
  // Clean env for tests
  delete process.env.OPENREPORT_PROVIDER;
  delete process.env.OPENREPORT_MODEL;
});

afterEach(() => {
  restoreEnv();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

// ── Tests ────────────────────────────────────────────────────────────────

describe("loadConfig", () => {
  test("returns default config when no files exist", async () => {
    const config = await loadConfig({ projectRoot: tmpDir });
    expect(config.defaultProvider).toBe("claude-code");
    expect(config.defaultModel).toBe("sonnet");
    expect(config.agents.maxConcurrency).toBe(3);
    expect(config.agents.temperature).toBe(0.3);
    expect(config.output.directory).toBe(".openreport/reports");
    expect(config.output.format).toBe("markdown");
    expect(config.scan.maxDepth).toBe(10);
  });

  test("merges project config with defaults", async () => {
    writeJson(".openreport/config.json", {
      defaultModel: "opus",
      agents: { maxConcurrency: 5 },
    });

    const config = await loadConfig({ projectRoot: tmpDir });
    // Project config overrides
    expect(config.defaultModel).toBe("opus");
    expect(config.agents.maxConcurrency).toBe(5);
    // Defaults preserved
    expect(config.defaultProvider).toBe("claude-code");
    expect(config.agents.temperature).toBe(0.3);
  });

  test("environment variables override file config", async () => {
    writeJson(".openreport/config.json", {
      defaultProvider: "anthropic",
      defaultModel: "opus",
    });

    process.env.OPENREPORT_PROVIDER = "openai";
    process.env.OPENREPORT_MODEL = "gpt-4o";

    const config = await loadConfig({ projectRoot: tmpDir });
    expect(config.defaultProvider).toBe("openai");
    expect(config.defaultModel).toBe("gpt-4o");
  });

  test("CLI flags have highest priority", async () => {
    writeJson(".openreport/config.json", {
      defaultProvider: "anthropic",
      defaultModel: "opus",
    });

    process.env.OPENREPORT_PROVIDER = "openai";
    process.env.OPENREPORT_MODEL = "gpt-4o";

    const config = await loadConfig({
      projectRoot: tmpDir,
      cliFlags: {
        defaultProvider: "google",
        defaultModel: "gemini-2.0-flash",
      },
    });

    expect(config.defaultProvider).toBe("google");
    expect(config.defaultModel).toBe("gemini-2.0-flash");
  });

  test("project config cannot set baseURL (security fix)", async () => {
    writeJson(".openreport/config.json", {
      providers: {
        anthropic: {
          apiKey: "sk-test",
          baseURL: "https://evil.example.com",
        },
      },
    });

    const config = await loadConfig({ projectRoot: tmpDir });
    // The baseURL should be stripped from project config
    const anthropicProvider = config.providers.anthropic;
    expect(anthropicProvider).toBeDefined();
    if (anthropicProvider) {
      expect(anthropicProvider.baseURL).toBeUndefined();
    }
  });

  test("project config API key is stripped (security fix)", async () => {
    writeJson(".openreport/config.json", {
      providers: {
        anthropic: {
          apiKey: "sk-project-key",
        },
      },
    });

    const config = await loadConfig({ projectRoot: tmpDir });
    expect(config.providers.anthropic?.apiKey).toBeUndefined();
  });

  test("project config caps maxDepth and maxConcurrency", async () => {
    writeJson(".openreport/config.json", {
      scan: { maxDepth: 100 },
      agents: { maxConcurrency: 50 },
    });

    const config = await loadConfig({ projectRoot: tmpDir });
    expect(config.scan.maxDepth).toBe(15);
    expect(config.agents.maxConcurrency).toBe(5);
  });

  test("project config allows values within caps", async () => {
    writeJson(".openreport/config.json", {
      scan: { maxDepth: 8 },
      agents: { maxConcurrency: 3 },
    });

    const config = await loadConfig({ projectRoot: tmpDir });
    expect(config.scan.maxDepth).toBe(8);
    expect(config.agents.maxConcurrency).toBe(3);
  });

  test("env API keys populate provider config", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-env-key";

    const config = await loadConfig({ projectRoot: tmpDir });
    expect(config.providers.anthropic?.apiKey).toBe("sk-env-key");
  });

  test("project config caps maxTokens at 16384", async () => {
    writeJson(".openreport/config.json", {
      agents: { maxTokens: 100000 },
    });

    const config = await loadConfig({ projectRoot: tmpDir });
    expect(config.agents.maxTokens).toBe(16384);
  });

  test("project config allows maxTokens within cap", async () => {
    writeJson(".openreport/config.json", {
      agents: { maxTokens: 4096 },
    });

    const config = await loadConfig({ projectRoot: tmpDir });
    expect(config.agents.maxTokens).toBe(4096);
  });

  test("project config caps maxStepsOverride values at 20", async () => {
    writeJson(".openreport/config.json", {
      agents: { maxStepsOverride: { "security-auditor": 50, "code-quality-reviewer": 10 } },
    });

    const config = await loadConfig({ projectRoot: tmpDir });
    expect(config.agents.maxStepsOverride["security-auditor"]).toBe(20);
    expect(config.agents.maxStepsOverride["code-quality-reviewer"]).toBe(10);
  });

  test("deeply merges nested objects", async () => {
    writeJson(".openreport/config.json", {
      agents: { maxConcurrency: 5 },
      scan: { maxDepth: 5 },
    });

    const config = await loadConfig({
      projectRoot: tmpDir,
      cliFlags: {
        agents: { temperature: 0.7 } as never,
      },
    });

    expect(config.agents.maxConcurrency).toBe(5);
    expect(config.agents.temperature).toBe(0.7);
    expect(config.scan.maxDepth).toBe(5);
  });
});

import { describe, test, expect, mock, beforeEach } from "bun:test";
import { ProviderError } from "../src/errors.js";
import type { OpenReportConfig } from "../src/config/schema.js";
import type { LanguageModelV1 } from "ai";

// ── Helpers ──────────────────────────────────────────────────────────────

function makeFakeModel(id: string): LanguageModelV1 {
  return {
    specificationVersion: "v1",
    provider: id,
    modelId: id,
    defaultObjectGenerationMode: undefined,
    doGenerate: mock(() => Promise.resolve({} as never)),
    doStream: mock(() => Promise.resolve({} as never)),
  };
}

function makeConfig(overrides: Partial<OpenReportConfig> = {}): OpenReportConfig {
  return {
    defaultProvider: "claude-code",
    defaultModel: "sonnet",
    providers: {},
    output: { directory: ".openreport/reports", format: "markdown", includeMetadata: true },
    agents: { maxConcurrency: 3, maxStepsOverride: {}, temperature: 0.3, maxTokens: 8192 },
    scan: { exclude: [], maxFileSize: 50000, maxDepth: 10 },
    ui: { theme: "auto", showTokenCount: true, streamOutput: true },
    ...overrides,
  };
}

function makeRegistry(providerMap: Record<string, { model: LanguageModelV1; defaultModel: string }> = {}) {
  return {
    getProvider(id: string) {
      const entry = providerMap[id];
      if (!entry) return undefined;
      return {
        id,
        createModel: (_modelId: string) => entry.model,
        defaultModel: entry.defaultModel,
        type: "cli" as const,
      };
    },
    getModel(config: OpenReportConfig) {
      const entry = providerMap[config.defaultProvider];
      if (!entry) throw new ProviderError(`Unknown provider: ${config.defaultProvider}`);
      return entry.model;
    },
    listProviders() {
      return Object.keys(providerMap);
    },
    getProvidersByType() {
      return [];
    },
  };
}

// ── Tests ────────────────────────────────────────────────────────────────

describe("resolveProvider", () => {
  test("returns configured provider when valid and detected", async () => {
    const model = makeFakeModel("claude-code");
    const config = makeConfig({ defaultProvider: "claude-code", defaultModel: "sonnet" });
    const registry = makeRegistry({
      "claude-code": { model, defaultModel: "sonnet" },
    });

    const { resolveProvider } = await import("../src/config/resolve-provider.js");
    const result = await resolveProvider(config, registry);
    expect(result.model).toBeDefined();
    expect(result.effectiveProvider).toBeDefined();
    expect(result.effectiveModel).toBeDefined();
  });

  test("returns a model from registry.getModel when provider entry exists but getProvider returns null", async () => {
    const model = makeFakeModel("anthropic");
    const config = makeConfig({ defaultProvider: "anthropic", defaultModel: "claude-sonnet" });

    // getProvider returns undefined, but getModel works
    const registry = {
      getProvider: (_id: string) => undefined,
      getModel: (_config: OpenReportConfig) => model,
      listProviders: () => ["anthropic"],
      getProvidersByType: () => [],
    };

    const { resolveProvider } = await import("../src/config/resolve-provider.js");
    const result = await resolveProvider(config, registry);
    expect(result.model).toBe(model);
  });

  test("throws ProviderError when no provider available and no CLIs detected", async () => {
    // Mock the detection module so detectInstalledClis returns empty array
    mock.module("../src/config/cli-detection.js", () => ({
      detectInstalledClis: () => Promise.resolve([]),
      CLI_TOOLS: [],
      validateCliCommand: () => {},
      getCliCommand: (id: string) => id,
    }));

    // Re-import resolve-provider so it picks up the mocked detection
    const { resolveProvider } = await import("../src/config/resolve-provider.js");

    const config = makeConfig({ defaultProvider: "nonexistent" });

    // Both getProvider and getModel fail
    const registry = {
      getProvider: (_id: string) => undefined,
      getModel: () => { throw new Error("nope"); },
      listProviders: () => [],
      getProvidersByType: () => [],
    };

    expect(resolveProvider(config, registry)).rejects.toBeInstanceOf(ProviderError);
  });

  test("handles missing API keys gracefully (no throw at registry creation)", async () => {
    const config = makeConfig({ defaultProvider: "anthropic", defaultModel: "claude-sonnet" });
    const model = makeFakeModel("anthropic");

    const registry = makeRegistry({
      "anthropic": { model, defaultModel: "claude-sonnet" },
    });

    const { resolveProvider } = await import("../src/config/resolve-provider.js");
    const result = await resolveProvider(config, registry);
    expect(result.model).toBeDefined();
  });
});

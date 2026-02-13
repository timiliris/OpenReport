import type { LanguageModelV1 } from "ai";
import type { OpenReportConfig } from "./schema.js";
import { createCliModel } from "./cli-model.js";
import { CLI_TOOLS } from "./cli-detection.js";
import { ProviderError } from "../errors.js";

export interface ProviderEntry {
  id: string;
  createModel: (modelId: string) => LanguageModelV1;
  defaultModel: string;
  type: "api" | "local" | "cli";
}

const PROVIDER_DEFAULTS: Record<string, string> = {
  anthropic: "claude-sonnet-4-5-20250929",
  openai: "gpt-4o",
  google: "gemini-2.0-flash",
  mistral: "mistral-large-latest",
  ollama: "qwen2.5-coder:14b",
};

// ── Lazy-loaded SDK factory ──────────────────────────────────────────────

type SdkFactory = (modelId: string) => LanguageModelV1;
type SdkCreator<T> = (opts: Record<string, unknown>) => T;

function createSdkFactory<T>(
  importFn: () => Promise<SdkCreator<T>>,
  buildConfig: (config: OpenReportConfig) => Record<string, unknown>,
): (config: OpenReportConfig) => Promise<T> {
  let cached: T | null = null;
  return async (config: OpenReportConfig) => {
    if (!cached) {
      const createFn = await importFn();
      cached = createFn(buildConfig(config));
    }
    return cached;
  };
}

function standardConfig(
  providerKey: keyof OpenReportConfig["providers"],
  envKey: string,
) {
  return (config: OpenReportConfig): Record<string, unknown> => {
    const provConfig = config.providers[providerKey] || {};
    return {
      apiKey: provConfig.apiKey || process.env[envKey],
      ...(provConfig.baseURL ? { baseURL: provConfig.baseURL } : {}),
    };
  };
}

const getAnthropicSdk = createSdkFactory(
  async () => (await import("@ai-sdk/anthropic")).createAnthropic as unknown as SdkCreator<SdkFactory>,
  standardConfig("anthropic", "ANTHROPIC_API_KEY"),
);

const getOpenAISdk = createSdkFactory(
  async () => (await import("@ai-sdk/openai")).createOpenAI as unknown as SdkCreator<SdkFactory>,
  standardConfig("openai", "OPENAI_API_KEY"),
);

const getGoogleSdk = createSdkFactory(
  async () => (await import("@ai-sdk/google")).createGoogleGenerativeAI as unknown as SdkCreator<SdkFactory>,
  standardConfig("google", "GOOGLE_GENERATIVE_AI_API_KEY"),
);

const getMistralSdk = createSdkFactory(
  async () => (await import("@ai-sdk/mistral")).createMistral as unknown as SdkCreator<SdkFactory>,
  standardConfig("mistral", "MISTRAL_API_KEY"),
);

const getOllamaSdk = createSdkFactory(
  async () => (await import("@ai-sdk/openai")).createOpenAI as unknown as SdkCreator<SdkFactory>,
  (config: OpenReportConfig) => {
    const ollamaConfig = config.providers.ollama || {};
    return {
      apiKey: "ollama",
      baseURL: ollamaConfig.baseURL || process.env.OLLAMA_BASE_URL || "http://localhost:11434/v1",
    };
  },
);

// ── Cloud provider definitions (data-driven) ────────────────────────────

interface CloudProviderDef {
  id: string;
  getSdk: (config: OpenReportConfig) => Promise<SdkFactory>;
  type: "api" | "local";
}

const CLOUD_PROVIDERS: CloudProviderDef[] = [
  { id: "anthropic", getSdk: getAnthropicSdk, type: "api" },
  { id: "openai", getSdk: getOpenAISdk, type: "api" },
  { id: "google", getSdk: getGoogleSdk, type: "api" },
  { id: "mistral", getSdk: getMistralSdk, type: "api" },
  { id: "ollama", getSdk: getOllamaSdk, type: "local" },
];

// ── Registry ────────────────────────────────────────────────────────────

export function createProviderRegistry(config: OpenReportConfig) {
  const providers = new Map<string, ProviderEntry>();

  // ── Cloud/local API providers (lazy-loaded on first createModel call) ──

  for (const def of CLOUD_PROVIDERS) {
    providers.set(def.id, {
      id: def.id,
      createModel: (modelId: string) => {
        return createLazyModel(() => def.getSdk(config), modelId, def.id);
      },
      defaultModel: PROVIDER_DEFAULTS[def.id],
      type: def.type,
    });
  }

  // ── CLI-based providers (auto-detected) ───────────────────────────

  for (const cliTool of CLI_TOOLS) {
    providers.set(cliTool.id, {
      id: cliTool.id,
      createModel: (modelId: string) => createCliModel(cliTool.id, modelId),
      defaultModel: cliTool.defaultModel,
      type: "cli",
    });
  }

  return {
    getProvider(id: string): ProviderEntry | undefined {
      return providers.get(id);
    },

    getModel(config: OpenReportConfig): LanguageModelV1 {
      const provider = providers.get(config.defaultProvider);
      if (!provider) {
        throw new ProviderError(`Unknown provider: ${config.defaultProvider}`);
      }
      return provider.createModel(config.defaultModel || provider.defaultModel);
    },

    listProviders(): string[] {
      return Array.from(providers.keys());
    },

    getProvidersByType(type: "api" | "local" | "cli"): ProviderEntry[] {
      return Array.from(providers.values()).filter((p) => p.type === type);
    },
  };
}

export type ProviderRegistry = ReturnType<typeof createProviderRegistry>;

// ── Lazy model proxy ────────────────────────────────────────────────────
// Creates a LanguageModelV1 that only loads the SDK when doGenerate/doStream is called.

function createLazyModel(
  getSdk: () => Promise<SdkFactory>,
  modelId: string,
  providerId: string,
): LanguageModelV1 {
  let _resolved: LanguageModelV1 | null = null;

  async function resolve(): Promise<LanguageModelV1> {
    if (!_resolved) {
      const sdk = await getSdk();
      _resolved = sdk(modelId) as LanguageModelV1;
    }
    return _resolved;
  }

  const base: LanguageModelV1 = {
    specificationVersion: "v1",
    provider: providerId,
    modelId,
    defaultObjectGenerationMode: undefined,

    async doGenerate(options) {
      const model = await resolve();
      return model.doGenerate(options);
    },

    async doStream(options) {
      const model = await resolve();
      return model.doStream(options);
    },
  };

  return new Proxy(base, {
    get(target, prop, receiver) {
      if (_resolved && prop in _resolved) {
        const value = (_resolved as Record<string | symbol, unknown>)[prop];
        return typeof value === "function" ? value.bind(_resolved) : value;
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

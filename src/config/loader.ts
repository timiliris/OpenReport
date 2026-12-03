import * as fs from "fs";
import * as path from "path";
import { ConfigError } from "../errors.js";
import { debugLog } from "../utils/debug.js";
import { DEFAULT_CONFIG } from "./defaults.js";
import { type OpenReportConfig, OpenReportConfigSchema } from "./schema.js";

async function readJsonFile(filePath: string): Promise<Record<string, unknown> | null> {
  try {
    const content = await fs.promises.readFile(filePath, "utf-8");
    return JSON.parse(content);
  } catch (e) {
    debugLog("config:readJsonFile", e);
    return null;
  }
}

function getGlobalConfigPath(): string {
  const home = process.env.HOME || process.env.USERPROFILE || "~";
  return path.join(home, ".openreport", "config.json");
}

function getProjectConfigPath(projectRoot: string): string {
  return path.join(projectRoot, ".openreport", "config.json");
}

const ENV_KEY_MAP: [string, string][] = [
  ["ANTHROPIC_API_KEY", "anthropic"],
  ["OPENAI_API_KEY", "openai"],
  ["GOOGLE_GENERATIVE_AI_API_KEY", "google"],
  ["MISTRAL_API_KEY", "mistral"],
];

function envToConfig(): Partial<OpenReportConfig> {
  const config: Record<string, unknown> = {};

  if (process.env.OPENREPORT_PROVIDER) {
    config.defaultProvider = process.env.OPENREPORT_PROVIDER;
  }
  if (process.env.OPENREPORT_MODEL) {
    config.defaultModel = process.env.OPENREPORT_MODEL;
  }

  for (const [envKey, providerName] of ENV_KEY_MAP) {
    const apiKey = process.env[envKey];
    if (apiKey) {
      config.providers = {
        ...((config.providers as Record<string, unknown>) || {}),
        [providerName]: { apiKey },
      };
    }
  }

  return config as Partial<OpenReportConfig>;
}

export interface LoadConfigOptions {
  projectRoot?: string;
  cliFlags?: Partial<OpenReportConfig>;
}

function stripSensitiveFields(config: Record<string, unknown>): Record<string, unknown> {
  const result = { ...config };
  if (result.providers && typeof result.providers === "object") {
    const providers = { ...(result.providers as Record<string, unknown>) };
    for (const key of Object.keys(providers)) {
      if (providers[key] && typeof providers[key] === "object") {
        const provider = { ...(providers[key] as Record<string, unknown>) };
        delete provider.baseURL;
        delete provider.apiKey;
        providers[key] = provider;
      }
    }
    result.providers = providers;
  }
  return result;
}

function capProjectConfig(config: Record<string, unknown>): Record<string, unknown> {
  const result = { ...config };

  // Cap scan settings
  if (result.scan && typeof result.scan === "object") {
    const scan = { ...(result.scan as Record<string, unknown>) };
    if (typeof scan.maxDepth === "number" && scan.maxDepth > 15) scan.maxDepth = 15;
    if (typeof scan.maxFileSize === "number" && scan.maxFileSize > 200000)
      scan.maxFileSize = 200000;
    result.scan = scan;
  }

  // Cap agent settings
  if (result.agents && typeof result.agents === "object") {
    const agents = { ...(result.agents as Record<string, unknown>) };
    if (typeof agents.maxConcurrency === "number" && agents.maxConcurrency > 5)
      agents.maxConcurrency = 5;
    if (typeof agents.maxTokens === "number" && agents.maxTokens > 16384) agents.maxTokens = 16384;
    if (agents.maxStepsOverride && typeof agents.maxStepsOverride === "object") {
      const steps = { ...(agents.maxStepsOverride as Record<string, unknown>) };
      for (const key of Object.keys(steps)) {
        if (typeof steps[key] === "number" && (steps[key] as number) > 20) steps[key] = 20;
      }
      agents.maxStepsOverride = steps;
    }
    result.agents = agents;
  }

  return result;
}

export async function loadConfig(options: LoadConfigOptions = {}): Promise<OpenReportConfig> {
  const projectRoot = options.projectRoot || process.cwd();

  // Note: Bun automatically loads .env from CWD.
  // We intentionally do NOT load .env from the target project root,
  // as a malicious repo could override API keys or redirect API calls.

  // Cascade: defaults < global config < project config < env vars < CLI flags
  const globalConfig = (await readJsonFile(getGlobalConfigPath())) || {};
  const projectConfig = (await readJsonFile(getProjectConfigPath(projectRoot))) || {};
  const envConfig = envToConfig();

  const merged = deepMerge(
    DEFAULT_CONFIG,
    globalConfig,
    capProjectConfig(stripSensitiveFields(projectConfig)),
    envConfig,
    options.cliFlags || {},
  );

  try {
    return OpenReportConfigSchema.parse(merged);
  } catch (e) {
    throw new ConfigError(`Invalid configuration: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/**
 * Recursively merges plain JSON objects (not class instances, arrays, or Maps).
 * Later values override earlier ones; nested plain objects are merged recursively.
 * Arrays and non-plain-object values are replaced wholesale.
 */
function deepMerge(...objects: Record<string, unknown>[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const obj of objects) {
    for (const key of Object.keys(obj)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      const val = obj[key];
      if (
        val &&
        typeof val === "object" &&
        !Array.isArray(val) &&
        result[key] &&
        typeof result[key] === "object" &&
        !Array.isArray(result[key])
      ) {
        result[key] = deepMerge(
          result[key] as Record<string, unknown>,
          val as Record<string, unknown>,
        );
      } else if (val !== undefined) {
        result[key] = val;
      }
    }
  }

  return result;
}

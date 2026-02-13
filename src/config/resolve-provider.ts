import type { LanguageModelV2 } from "@ai-sdk/provider";
import type { OpenReportConfig } from "./schema.js";
import type { ProviderRegistry } from "./providers.js";
import { detectInstalledClis } from "./cli-detection.js";
import { ProviderError } from "../errors.js";
import { debugLog } from "../utils/debug.js";

export interface ResolvedProvider {
  model: LanguageModelV2;
  effectiveProvider: string;
  effectiveModel: string;
  warnings: string[];
}

export async function resolveProvider(
  config: OpenReportConfig,
  registry: ProviderRegistry,
): Promise<ResolvedProvider> {
  const detectedClis = await detectInstalledClis();
  const warnings: string[] = [];

  let effectiveProvider = config.defaultProvider;
  let effectiveModel = config.defaultModel;

  const isConfiguredAvailable = detectedClis.some(
    (c) => c.id === config.defaultProvider,
  );
  if (!isConfiguredAvailable && detectedClis.length > 0) {
    const msg = `Configured provider '${config.defaultProvider}' unavailable, using CLI fallback: ${detectedClis[0].id}`;
    debugLog("provider:fallback", msg);
    warnings.push(msg);
    effectiveProvider = detectedClis[0].id;
    effectiveModel = detectedClis[0].defaultModel;
  }

  let model: LanguageModelV2;
  try {
    const provider = registry.getProvider(effectiveProvider);
    if (provider) {
      model = provider.createModel(effectiveModel);
    } else {
      model = registry.getModel(config);
    }
  } catch {
    if (detectedClis.length > 0) {
      const fallbackProvider = registry.getProvider(detectedClis[0].id);
      if (!fallbackProvider) {
        throw new ProviderError(`Provider "${detectedClis[0].id}" not found in registry`);
      }
      model = fallbackProvider.createModel(detectedClis[0].defaultModel);
      const msg = `Provider '${effectiveProvider}' failed to initialize, using CLI fallback: ${detectedClis[0].id}`;
      debugLog("provider:fallback", msg);
      warnings.push(msg);
      effectiveProvider = detectedClis[0].id;
      effectiveModel = detectedClis[0].defaultModel;
    } else {
      throw new ProviderError("No code agents found. Install one of: claude, gemini, codex");
    }
  }

  return { model, effectiveProvider, effectiveModel, warnings };
}

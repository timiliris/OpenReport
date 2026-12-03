import { render } from "ink";
import React from "react";
import { App } from "../app/App.js";
import { loadConfig } from "../config/loader.js";
import { createProviderRegistry } from "../config/providers.js";
import { resolveProvider } from "../config/resolve-provider.js";

export async function runInteractive(projectRoot: string) {
  const config = await loadConfig({ projectRoot });
  const registry = createProviderRegistry(config);
  const { model, effectiveProvider, effectiveModel } = await resolveProvider(config, registry);

  const effectiveConfig = {
    ...config,
    defaultProvider: effectiveProvider,
    defaultModel: effectiveModel,
  };

  const { waitUntilExit } = render(
    <App
      projectRoot={projectRoot}
      initialModel={model}
      initialModelId={effectiveModel}
      initialConfig={effectiveConfig}
    />,
  );

  await waitUntilExit();
}

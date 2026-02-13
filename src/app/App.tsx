import React, { useState, useCallback } from "react";
import { Box, useApp } from "ink";
import { HomeScreen } from "../screens/HomeScreen.js";
import { GenerationScreen } from "../screens/GenerationScreen.js";
import { ViewerScreen } from "../screens/ViewerScreen.js";
import { HistoryScreen } from "../screens/HistoryScreen.js";
import { ConfigScreen, type ConfigChanges } from "../screens/ConfigScreen.js";
import { createProviderRegistry } from "../config/providers.js";
import { saveProjectConfig } from "../config/saver.js";
import { debugLog } from "../utils/debug.js";
import type { LanguageModelV2 } from "@ai-sdk/provider";
import type { Screen, NavigationState } from "../types/index.js";
import type { OpenReportConfig } from "../config/schema.js";

interface AppProps {
  projectRoot: string;
  initialModel: LanguageModelV2;
  initialModelId: string;
  initialConfig: OpenReportConfig;
}

export function App({
  projectRoot,
  initialModel,
  initialModelId,
  initialConfig,
}: AppProps) {
  const { exit } = useApp();
  const [nav, setNav] = useState<NavigationState>({ screen: "home" });
  const [config, setConfig] = useState<OpenReportConfig>(initialConfig);
  const [model, setModel] = useState<LanguageModelV2>(initialModel);
  const [modelId, setModelId] = useState<string>(initialModelId);

  const navigate = useCallback(
    (screen: Screen, params?: Record<string, string>) => {
      setNav({ screen, params });
    },
    []
  );

  const handleQuit = useCallback(() => {
    exit();
  }, [exit]);

  const handleConfigSave = useCallback(
    (changes: ConfigChanges) => {
      // Update config state
      const newConfig: OpenReportConfig = {
        ...config,
        defaultProvider: changes.defaultProvider,
        defaultModel: changes.defaultModel,
        agents: {
          ...config.agents,
          maxConcurrency: changes.maxConcurrency,
          temperature: changes.temperature,
        },
        features: {
          ...config.features,
          todoList: changes.todoList,
        },
      };
      setConfig(newConfig);

      // Recreate provider/model
      try {
        const registry = createProviderRegistry(newConfig);
        const newModel = registry.getModel(newConfig);
        setModel(newModel);
        setModelId(changes.defaultModel);
      } catch (e) {
        debugLog("app:configChange", e);
        // Provider may fail if no API key - that's OK, will fail at generation time
        setModelId(changes.defaultModel);
      }

      // Persist to disk (async — fire-and-forget with error logging)
      saveProjectConfig(projectRoot, {
        defaultProvider: changes.defaultProvider,
        defaultModel: changes.defaultModel,
        agents: {
          maxConcurrency: changes.maxConcurrency,
          temperature: changes.temperature,
        },
        features: {
          todoList: changes.todoList,
        },
      }).catch((e) => debugLog("app:saveConfig", e));
    },
    [config, projectRoot]
  );

  switch (nav.screen) {
    case "home":
      return (
        <HomeScreen
          projectRoot={projectRoot}
          modelName={modelId}
          config={config}
          onNavigate={navigate}
          onQuit={handleQuit}
        />
      );

    case "generation":
      return (
        <GenerationScreen
          projectRoot={projectRoot}
          reportType={nav.params?.reportType || "full-audit"}
          model={model}
          modelId={modelId}
          config={config}
          onNavigate={navigate}
          generateTodoList={nav.params?.todoList === "true"}
        />
      );

    case "viewer":
      return (
        <ViewerScreen
          projectRoot={projectRoot}
          reportId={nav.params?.reportId || ""}
          onNavigate={navigate}
        />
      );

    case "history":
      return (
        <HistoryScreen projectRoot={projectRoot} onNavigate={navigate} />
      );

    case "config":
      return (
        <ConfigScreen
          config={config}
          onNavigate={navigate}
          onSave={handleConfigSave}
        />
      );

    default:
      return (
        <HomeScreen
          projectRoot={projectRoot}
          modelName={modelId}
          config={config}
          onNavigate={navigate}
          onQuit={handleQuit}
        />
      );
  }
}

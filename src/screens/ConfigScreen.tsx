import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import Spinner from "ink-spinner";
import { Header } from "../components/layout/Header.js";
import { Footer } from "../components/layout/Footer.js";
import { Container } from "../components/layout/Container.js";
import {
  detectInstalledClis,
  type DetectedCli,
} from "../config/cli-detection.js";
import { useTerminalSize } from "../hooks/useTerminalSize.js";
import type { OpenReportConfig } from "../config/schema.js";
import type { Screen } from "../types/index.js";

export interface ConfigChanges {
  defaultProvider: string;
  defaultModel: string;
  maxConcurrency: number;
  temperature: number;
  todoList: boolean;
}

interface ConfigScreenProps {
  config: OpenReportConfig;
  onNavigate: (screen: Screen, params?: Record<string, string>) => void;
  onSave: (changes: ConfigChanges) => void;
}

// Models available per CLI agent
const CLI_MODELS: Record<string, string[]> = {
  "claude-code": ["sonnet", "opus", "haiku"],
  "gemini-cli": ["gemini-cli"],
  "codex-cli": ["codex-cli"],
};

type ConfigField = "provider" | "model" | "concurrency" | "temperature" | "todoList";

export function ConfigScreen({
  config,
  onNavigate,
  onSave,
}: ConfigScreenProps) {
  const [selectedField, setSelectedField] = useState<number>(0);
  const [currentProvider, setCurrentProvider] = useState(
    config.defaultProvider
  );
  const [currentModel, setCurrentModel] = useState(config.defaultModel);
  const [concurrency, setConcurrency] = useState(config.agents.maxConcurrency);
  const [temperature, setTemperature] = useState(config.agents.temperature);
  const [todoList, setTodoList] = useState(config.features?.todoList ?? false);
  const [saved, setSaved] = useState(false);

  // CLI tools state
  const [detectedClis, setDetectedClis] = useState<DetectedCli[]>([]);
  const [cliDetecting, setCliDetecting] = useState(true);

  // Detect installed CLI tools on mount
  useEffect(() => {
    setCliDetecting(true);
    detectInstalledClis().then((clis) => {
      setDetectedClis(clis);
      setCliDetecting(false);

      // Auto-switch to first available agent if current isn't detected
      const currentIsAvailable = clis.some((c) => c.id === currentProvider);
      if (!currentIsAvailable && clis.length > 0) {
        setCurrentProvider(clis[0].id);
        const models = CLI_MODELS[clis[0].id] || [];
        if (models.length > 0) {
          setCurrentModel(models[0]);
        }
      }
    });
  }, []);

  // Only CLI agents are available for analysis
  const allProviders = detectedClis.map((c) => c.id);

  const getModelsForProvider = (provider: string): string[] => {
    return CLI_MODELS[provider] || [];
  };

  const getProviderLabel = (id: string): string => {
    const cli = detectedClis.find((c) => c.id === id);
    if (cli) return cli.name;
    return id;
  };

  const isDetected = detectedClis.some((c) => c.id === currentProvider);

  const hasChanges =
    currentProvider !== config.defaultProvider ||
    currentModel !== config.defaultModel ||
    concurrency !== config.agents.maxConcurrency ||
    temperature !== config.agents.temperature ||
    todoList !== (config.features?.todoList ?? false);

  const fields: Array<{ id: ConfigField; label: string; value: string }> = [
    {
      id: "provider",
      label: "Agent",
      value: getProviderLabel(currentProvider),
    },
    { id: "model", label: "Model", value: currentModel },
    {
      id: "concurrency",
      label: "Max Concurrency",
      value: String(concurrency),
    },
    { id: "temperature", label: "Temperature", value: String(temperature) },
    { id: "todoList", label: "Todo List", value: todoList ? "ON" : "OFF" },
  ];

  useInput((input, key) => {
    if (key.upArrow) {
      setSelectedField((prev) => Math.max(0, prev - 1));
      setSaved(false);
    } else if (key.downArrow) {
      setSelectedField((prev) => Math.min(fields.length - 1, prev + 1));
      setSaved(false);
    } else if (key.leftArrow || key.rightArrow) {
      setSaved(false);
      const field = fields[selectedField];
      const direction = key.rightArrow ? 1 : -1;

      switch (field.id) {
        case "provider": {
          if (allProviders.length === 0) break;
          const idx = allProviders.indexOf(currentProvider);
          const newIdx =
            (idx + direction + allProviders.length) % allProviders.length;
          const newProvider = allProviders[newIdx];
          setCurrentProvider(newProvider);
          // Auto-select first model
          const models = getModelsForProvider(newProvider);
          if (models.length > 0 && !models.includes(currentModel)) {
            setCurrentModel(models[0]);
          }
          break;
        }
        case "model": {
          const models = getModelsForProvider(currentProvider);
          if (models.length === 0) break;
          const idx = models.indexOf(currentModel);
          const newIdx = (idx + direction + models.length) % models.length;
          setCurrentModel(models[newIdx]);
          break;
        }
        case "concurrency": {
          setConcurrency((prev) =>
            Math.min(10, Math.max(1, prev + direction))
          );
          break;
        }
        case "temperature": {
          setTemperature((prev) => {
            const next = prev + direction * 0.1;
            return Math.round(Math.min(1, Math.max(0, next)) * 10) / 10;
          });
          break;
        }
        case "todoList": {
          setTodoList((prev) => !prev);
          break;
        }
      }
    } else if (key.return || input === "s") {
      onSave({
        defaultProvider: currentProvider,
        defaultModel: currentModel,
        maxConcurrency: concurrency,
        temperature,
        todoList,
      });
      setSaved(true);
    } else if (key.escape || input === "q") {
      onNavigate("home");
    }
  });

  const { columns, rows } = useTerminalSize();

  return (
    <Box flexDirection="column" width={columns} height={rows}>
      <Header modelName={currentModel} />

      <Container>
        <Text bold>Configuration</Text>
        <Text color="gray">
          Use arrows to change values, Enter to save
        </Text>

        <Box flexDirection="column" paddingY={1}>
          {fields.map((field, i) => (
            <Box key={field.id} flexDirection="row" gap={2}>
              <Text color={i === selectedField ? "yellow" : "gray"}>
                {i === selectedField ? ">" : " "}
              </Text>
              <Box width={20}>
                <Text bold={i === selectedField}>{field.label}</Text>
              </Box>
              <Text color="cyan">
                {i === selectedField ? "◀ " : "  "}
                {field.value}
                {i === selectedField ? " ▶" : "  "}
              </Text>
            </Box>
          ))}
        </Box>

        {/* Agent status */}
        <Box flexDirection="column" paddingY={0} gap={0}>
          {cliDetecting ? (
            <Box gap={1}>
              <Spinner type="dots" />
              <Text color="gray">Detecting installed agents...</Text>
            </Box>
          ) : detectedClis.length === 0 ? (
            <Box flexDirection="column">
              <Text color="red">
                No code agents detected on your system
              </Text>
              <Text color="gray">
                Install one of: claude, gemini, codex
              </Text>
            </Box>
          ) : (
            <Box flexDirection="column" gap={0}>
              {isDetected && (
                <Text color="green">
                  {getProviderLabel(currentProvider)} detected - uses your existing authentication
                </Text>
              )}
              {!isDetected && (
                <Text color="yellow">
                  {currentProvider} not found - use arrows to select an installed agent
                </Text>
              )}
              <Text color="gray" dimColor>
                Available: {detectedClis.map((c) => c.name).join(", ")}
              </Text>
            </Box>
          )}
        </Box>

        <Box paddingY={1}>
          {saved ? (
            <Text color="green" bold>
              Configuration saved!
            </Text>
          ) : hasChanges ? (
            <Text color="yellow">
              Unsaved changes - press Enter or [s] to save
            </Text>
          ) : (
            <Text color="gray">No changes</Text>
          )}
        </Box>
      </Container>

      <Footer
        actions={[
          { key: "←→", label: "Change" },
          { key: "↑↓", label: "Navigate" },
          { key: "enter", label: "Save" },
          { key: "esc", label: "Back" },
        ]}
      />
    </Box>
  );
}

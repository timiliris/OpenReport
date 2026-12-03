import * as fs from "fs";
import * as path from "path";
import { debugLog } from "../utils/debug.js";

export interface SaveableConfig {
  defaultProvider: string;
  defaultModel: string;
  agents?: {
    maxConcurrency?: number;
    temperature?: number;
  };
  features?: {
    todoList?: boolean;
  };
}

export async function saveProjectConfig(
  projectRoot: string,
  config: SaveableConfig,
): Promise<void> {
  const configDir = path.join(projectRoot, ".openreport");
  const configFile = path.join(configDir, "config.json");

  await fs.promises.mkdir(configDir, { recursive: true });

  // Merge with existing config if present
  let existing: Record<string, unknown> = {};
  try {
    const content = await fs.promises.readFile(configFile, "utf-8");
    existing = JSON.parse(content);
  } catch (e) {
    debugLog("config:readExisting", e);
  }

  const merged = {
    ...existing,
    defaultProvider: config.defaultProvider,
    defaultModel: config.defaultModel,
    agents: {
      ...((existing.agents as Record<string, unknown>) || {}),
      ...(config.agents || {}),
    },
    features: {
      ...((existing.features as Record<string, unknown>) || {}),
      ...(config.features || {}),
    },
  };

  await fs.promises.writeFile(configFile, JSON.stringify(merged, null, 2), "utf-8");
}

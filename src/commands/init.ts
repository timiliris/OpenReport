import * as fs from "fs";
import * as path from "path";
import chalk from "chalk";
import { DEFAULT_CONFIG } from "../config/defaults.js";

export async function runInit(projectRoot: string, options: { yes?: boolean }) {
  const configDir = path.join(projectRoot, ".openreport");
  const configFile = path.join(configDir, "config.json");
  const reportsDir = path.join(configDir, "reports");

  // Check if already initialized
  let configExists = false;
  try {
    await fs.promises.access(configFile);
    configExists = true;
  } catch {
    // File doesn't exist
  }

  if (configExists && !options.yes) {
    console.log(
      chalk.yellow("OpenReport is already initialized in this project.")
    );
    console.log(chalk.gray(`Config: ${configFile}`));
    return;
  }

  // Create directories
  await fs.promises.mkdir(reportsDir, { recursive: true });

  // Write default config
  const config = {
    defaultProvider: DEFAULT_CONFIG.defaultProvider,
    defaultModel: DEFAULT_CONFIG.defaultModel,
    agents: {
      maxConcurrency: DEFAULT_CONFIG.agents.maxConcurrency,
      temperature: DEFAULT_CONFIG.agents.temperature,
    },
    output: {
      format: DEFAULT_CONFIG.output.format,
    },
  };

  await fs.promises.writeFile(configFile, JSON.stringify(config, null, 2), "utf-8");

  // Add to .gitignore if it exists
  const gitignorePath = path.join(projectRoot, ".gitignore");
  let gitignoreExists = false;
  try {
    await fs.promises.access(gitignorePath);
    gitignoreExists = true;
  } catch {
    // No .gitignore
  }

  if (gitignoreExists) {
    const gitignore = await fs.promises.readFile(gitignorePath, "utf-8");
    if (!gitignore.includes(".openreport/")) {
      await fs.promises.appendFile(
        gitignorePath,
        "\n# OpenReport\n.openreport/\n",
        "utf-8"
      );
      console.log(chalk.gray("Added .openreport/ to .gitignore"));
    }
  }

  console.log(chalk.green("OpenReport initialized successfully!"));
  console.log(chalk.gray(`Config: ${configFile}`));
  console.log(chalk.gray(`Reports: ${reportsDir}`));
  console.log();
  console.log(
    chalk.cyan("Set your API key as an environment variable:")
  );
  console.log(
    chalk.white("  export ANTHROPIC_API_KEY=your-key-here")
  );
  console.log();
  console.log(chalk.cyan("Then run:"));
  console.log(chalk.white("  openreport"));
}

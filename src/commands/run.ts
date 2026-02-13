import chalk from "chalk";
import * as fs from "fs";
import * as path from "path";
import { loadConfig } from "../config/loader.js";
import { createProviderRegistry } from "../config/providers.js";
import { resolveProvider } from "../config/resolve-provider.js";
import { ProgressTracker } from "../pipeline/progress.js";
import { runPipeline } from "../pipeline/runner.js";
import { saveReport } from "../storage/report-store.js";
import { REPORT_TYPES } from "../config/defaults.js";
import { formatDuration, formatTokens } from "../utils/format.js";
import type { AgentStatus, PipelinePhase } from "../types/index.js";

function logPhase(msg: string) {
  process.stderr.write(`\r${chalk.cyan("\u25cf")} ${msg}   `);
}

function logDone(msg: string) {
  process.stderr.write(`\r${chalk.green("\u2714")} ${msg}\n`);
}

export interface RunOptions {
  model?: string;
  provider?: string;
  output?: string;
  format?: "markdown" | "json";
  quiet?: boolean;
  todo?: boolean;
}

export async function runHeadless(
  projectRoot: string,
  reportType: string,
  options: RunOptions = {}
) {
  // Validate report type
  const validTypes = Object.keys(REPORT_TYPES);
  if (!validTypes.includes(reportType)) {
    console.error(
      chalk.red(`Unknown report type: ${reportType}`)
    );
    console.log(
      chalk.gray(`Valid types: ${validTypes.join(", ")}`)
    );
    process.exit(1);
  }

  const config = await loadConfig({
    projectRoot,
    cliFlags: {
      ...(options.model ? { defaultModel: options.model } : {}),
      ...(options.provider ? { defaultProvider: options.provider } : {}),
    },
  });

  const registry = createProviderRegistry(config);
  let model;
  let modelId;
  if (options.provider) {
    model = registry.getModel(config);
    modelId = config.defaultModel;
  } else {
    const resolved = await resolveProvider(config, registry);
    model = resolved.model;
    modelId = resolved.effectiveModel;
    config.defaultProvider = resolved.effectiveProvider;
    config.defaultModel = resolved.effectiveModel;
  }

  const progress = new ProgressTracker();
  logPhase("Starting analysis...");

  progress.on("phaseChange", (phase: PipelinePhase) => {
    if (!options.quiet) {
      logPhase(`Phase: ${phase}`);
    }
  });

  progress.on("agentStatusChange", (status: AgentStatus) => {
    if (!options.quiet) {
      const icon =
        status.status === "completed"
          ? chalk.green("\u2713")
          : status.status === "failed"
            ? chalk.red("\u2717")
            : status.status === "running"
              ? chalk.cyan("\u25c9")
              : chalk.gray("\u25cb");
      logPhase(`${icon} ${status.agentName}: ${status.statusMessage || status.status}`);
    }
  });

  try {
    const report = await runPipeline({
      projectRoot,
      reportType,
      model,
      modelId,
      config,
      progress,
      generateTodoList: options.todo ?? config.features?.todoList ?? false,
    });

    logDone("Analysis complete");

    // Save report
    const savedPath = await saveReport(projectRoot, report);

    // Optionally save to custom output path
    if (options.output) {
      const outputPath = path.resolve(projectRoot, options.output);
      await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });

      if (options.format === "json") {
        await fs.promises.writeFile(
          outputPath,
          JSON.stringify(report, null, 2),
          "utf-8"
        );
      } else {
        await fs.promises.writeFile(outputPath, report.markdownContent, "utf-8");
      }
      console.log(chalk.gray(`Output: ${outputPath}`));
    }

    if (!options.quiet) {
      const totalTokens =
        report.metadata.tokens.input + report.metadata.tokens.output;

      console.log();
      console.log(chalk.green.bold("Report generated successfully!"));
      console.log(chalk.gray(`ID: ${report.metadata.id}`));
      console.log(chalk.gray(`Grade: ${report.metadata.grade}`));
      console.log(
        chalk.gray(`Duration: ${formatDuration(report.metadata.duration)}`)
      );
      console.log(chalk.gray(`Tokens: ${formatTokens(totalTokens)}`));
      console.log(chalk.gray(`Saved: ${savedPath}`));
      console.log();

      // Print finding summary
      const { findingSummary } = report;
      if (findingSummary.critical > 0) {
        console.log(
          chalk.red(`  ${findingSummary.critical} critical findings`)
        );
      }
      if (findingSummary.warning > 0) {
        console.log(
          chalk.yellow(`  ${findingSummary.warning} warnings`)
        );
      }
      if (findingSummary.info > 0) {
        console.log(chalk.blue(`  ${findingSummary.info} info`));
      }
      if (findingSummary.suggestion > 0) {
        console.log(
          chalk.magenta(`  ${findingSummary.suggestion} suggestions`)
        );
      }
    }
  } catch (err: unknown) {
    process.stderr.write(`\r${chalk.red("\u2718")} Report generation failed\n`);
    const msg = err instanceof Error ? err.message : String(err);
    console.error(chalk.red(msg));
    process.exit(1);
  }
}

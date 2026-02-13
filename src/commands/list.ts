import chalk from "chalk";
import { listReports } from "../storage/report-store.js";
import { formatDate, formatDuration, formatTokens } from "../utils/format.js";
import { getGradeTerminalColor } from "../utils/grade-colors.js";

const CHALK_COLORS: Record<string, (s: string) => string> = {
  green: chalk.green,
  cyan: chalk.cyan,
  yellow: chalk.yellow,
  red: chalk.red,
  redBright: chalk.redBright,
  white: chalk.white,
};

export interface ListOptions {
  json?: boolean;
  limit?: number;
}

export async function runList(projectRoot: string, options: ListOptions = {}) {
  const limited = await listReports(projectRoot, options.limit || 50);

  if (options.json) {
    console.log(JSON.stringify(limited, null, 2));
    return;
  }

  if (limited.length === 0) {
    console.log(chalk.gray("No reports found."));
    console.log(
      chalk.gray('Run "openreport" to generate your first report.')
    );
    return;
  }

  console.log(chalk.bold(`Reports (${limited.length}):`));
  console.log();

  for (const report of limited) {
    const colorName = getGradeTerminalColor(report.grade || "");
    const gradeColor = CHALK_COLORS[colorName] || chalk.white;

    const totalTokens = report.tokens.input + report.tokens.output;

    console.log(
      `  ${chalk.bold(report.id)} ${gradeColor(`[${report.grade || "?"}]`)} ${chalk.white(report.type)}`
    );
    console.log(
      `    ${chalk.gray(formatDate(report.createdAt))} | ${chalk.gray(formatDuration(report.duration))} | ${chalk.gray(report.model)} | ${chalk.gray(formatTokens(totalTokens) + " tokens")}`
    );
    console.log();
  }
}

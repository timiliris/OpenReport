import chalk from "chalk";

export const colors = {
  primary: "#7C3AED",
  secondary: "#06B6D4",
  success: "#10B981",
  warning: "#F59E0B",
  error: "#EF4444",
  info: "#3B82F6",
  muted: "#6B7280",
  text: "#E5E7EB",
  bg: "#111827",
  border: "#374151",
};

export const severity = {
  critical: chalk.hex("#EF4444"),
  warning: chalk.hex("#F59E0B"),
  info: chalk.hex("#3B82F6"),
  suggestion: chalk.hex("#8B5CF6"),
};

export const severityBg = {
  critical: chalk.bgHex("#EF4444").white.bold,
  warning: chalk.bgHex("#F59E0B").black.bold,
  info: chalk.bgHex("#3B82F6").white.bold,
  suggestion: chalk.bgHex("#8B5CF6").white.bold,
};

export const agentStatus = {
  pending: chalk.hex("#6B7280"),
  running: chalk.hex("#06B6D4"),
  completed: chalk.hex("#10B981"),
  failed: chalk.hex("#EF4444"),
  skipped: chalk.hex("#9CA3AF"),
};

export const agentStatusIcon = {
  pending: "○",
  running: "◉",
  completed: "✓",
  failed: "✗",
  skipped: "⊘",
};

export const ui = {
  title: chalk.hex("#7C3AED").bold,
  subtitle: chalk.hex("#06B6D4"),
  dim: chalk.hex("#6B7280"),
  highlight: chalk.hex("#F59E0B"),
  link: chalk.hex("#3B82F6").underline,
  bold: chalk.bold,
  border: chalk.hex("#374151"),
};

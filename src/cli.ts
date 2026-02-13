import { Cli, Command, Option } from "clipanion";

class DefaultCommand extends Command {
  static paths = [Command.Default];

  static usage = Command.Usage({
    description: "Launch the interactive TUI",
  });

  async execute() {
    const { runInteractive } = await import("./commands/interactive.js");
    await runInteractive(process.cwd());
  }
}

class InitCommand extends Command {
  static paths = [["init"]];

  static usage = Command.Usage({
    description: "Initialize OpenReport in the current project",
  });

  yes = Option.Boolean("--yes,-y", false, {
    description: "Skip prompts and use defaults",
  });

  async execute() {
    const { runInit } = await import("./commands/init.js");
    await runInit(process.cwd(), { yes: this.yes });
  }
}

class RunCommand extends Command {
  static paths = [["run"]];

  static usage = Command.Usage({
    description: "Generate a report in headless mode",
    examples: [
      ["Full audit", "$0 run full-audit"],
      ["Security review", "$0 run security-review"],
      ["With custom model", "$0 run full-audit --model gpt-4o"],
    ],
  });

  type = Option.String({ required: true });

  model = Option.String("--model,-m", {
    description: "Model to use (e.g., claude-sonnet-4-5-20250929, gpt-4o)",
  });

  provider = Option.String("--provider,-p", {
    description: "AI provider (anthropic, openai, google, mistral)",
  });

  output = Option.String("--output,-o", {
    description: "Custom output file path",
  });

  format = Option.String("--format,-f", {
    description: "Output format (markdown, json)",
  });

  quiet = Option.Boolean("--quiet,-q", false, {
    description: "Suppress progress output",
  });

  todo = Option.Boolean("--todo", false, {
    description: "Generate a prioritized todo list from findings",
  });

  async execute() {
    const { runHeadless } = await import("./commands/run.js");
    await runHeadless(process.cwd(), this.type, {
      model: this.model,
      provider: this.provider,
      output: this.output,
      format: this.format as "markdown" | "json" | undefined,
      quiet: this.quiet,
      todo: this.todo,
    });
  }
}

class ListCommand extends Command {
  static paths = [["list"], ["ls"]];

  static usage = Command.Usage({
    description: "List past reports",
  });

  json = Option.Boolean("--json", false, {
    description: "Output as JSON",
  });

  limit = Option.String("--limit,-n", {
    description: "Maximum number of reports to show",
  });

  async execute() {
    const { runList } = await import("./commands/list.js");
    await runList(process.cwd(), {
      json: this.json,
      limit: this.limit ? parseInt(this.limit, 10) : undefined,
    });
  }
}

class ViewCommand extends Command {
  static paths = [["view"]];

  static usage = Command.Usage({
    description: "View a report in the TUI viewer",
    examples: [
      ["View by ID", "$0 view rpt_V1StGXR8"],
      ["Raw markdown output", "$0 view rpt_V1StGXR8 --raw"],
    ],
  });

  id = Option.String({ required: true });

  raw = Option.Boolean("--raw", false, {
    description: "Output raw markdown instead of TUI",
  });

  async execute() {
    const { runView } = await import("./commands/view.js");
    await runView(process.cwd(), this.id, { raw: this.raw });
  }
}

export function createCli() {
  const cli = new Cli({
    binaryLabel: "openreport",
    binaryName: "openreport",
    binaryVersion: "0.1.0",
  });

  cli.register(DefaultCommand);
  cli.register(InitCommand);
  cli.register(RunCommand);
  cli.register(ListCommand);
  cli.register(ViewCommand);

  return cli;
}

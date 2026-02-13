# Contributing to OpenReport

Thanks for your interest in contributing! This guide will help you get started.

## Prerequisites

- [Bun](https://bun.sh) >= 1.0

## Setup

```bash
# Clone the repo
git clone https://github.com/timiliris/OpenReport.git
cd OpenReport

# Install dependencies
bun install
```

## Scripts

| Script | Description |
|---|---|
| `bun run start` | Run OpenReport |
| `bun run dev` | Run with watch mode (auto-restart on changes) |
| `bun run typecheck` | Type-check with TypeScript (`tsc --noEmit`) |
| `bun run lint` | Lint with Biome |
| `bun run test` | Run tests with coverage |
| `bun run check` | Run typecheck + lint + test (all at once) |

## Architecture Overview

```
src/
  agents/        # AI agent definitions (one per analysis type)
  app/           # Ink React app entry point and theme
  commands/      # CLI command handlers (run, init, list, view, interactive)
  components/    # Reusable Ink React components
  config/        # Configuration loading, schema, provider setup
  hooks/         # React hooks (terminal size, report generation)
  ingestion/     # File tree scanning and context selection
  pipeline/      # Agent runner, extraction, combiner, progress tracking
  report/        # HTML rendering and browser opening
  schemas/       # Zod schemas for findings and reports
  screens/       # TUI screens (Home, Config, Generation, History, Viewer)
  storage/       # Report persistence (metadata, report store)
  tools/         # Tools available to AI agents (read-file, glob, grep, etc.)
  types/         # Shared TypeScript types
  utils/         # Utility functions
  cli.ts         # CLI entry point (Clipanion commands)
  errors.ts      # Custom error classes
bin/
  openreport.ts  # Binary entry point
```

### Key concepts

- **Agents** (`src/agents/`) define the system prompt and configuration for each analysis type. They are registered in `src/agents/registry.ts`.
- **Pipeline** (`src/pipeline/`) orchestrates agent execution: `runner.ts` runs individual agents, `extraction.ts` extracts structured JSON from agent output, `combiner.ts` merges sub-reports into a final report.
- **Providers** (`src/config/providers.ts`) are API-based (Anthropic, OpenAI, etc.) or CLI-based (Claude Code, Gemini CLI, Codex CLI). CLI providers wrap existing CLI tools via subprocess (`src/config/cli-model.ts`).
- **Screens** (`src/screens/`) are Ink React components for the interactive TUI.

## Pull Request Guidelines

1. Fork the repo and create a feature branch from `main`
2. Make your changes
3. Run `bun run check` before pushing (this runs typecheck + lint + test)
4. Open a PR with a clear description of what you changed and why

### Code style

- TypeScript strict mode
- Formatting and linting handled by [Biome](https://biomejs.dev/)
- Zod schemas for all data validation
- Ink (React) for terminal UI components

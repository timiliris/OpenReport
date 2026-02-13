# CLAUDE.md

## Build & Test Commands

```bash
bun install              # Install dependencies
bun run start            # Run OpenReport
bun run dev              # Run with watch mode
bun run typecheck        # Type-check (tsc --noEmit)
bun run lint             # Lint with Biome
bun run test             # Run tests with coverage
bun run check            # Typecheck + lint + test
```

## Project Structure

```
src/
  agents/        # AI agent definitions + registry
  app/           # Ink React app + theme
  commands/      # CLI commands (run, init, list, view, interactive)
  components/    # Reusable Ink React components
  config/        # Config loading, schema, providers, CLI detection
  hooks/         # React hooks
  ingestion/     # File tree scanning, context selection
  pipeline/      # Agent runner, extraction, combiner, progress
  report/        # HTML rendering
  schemas/       # Zod schemas (findings, report)
  screens/       # TUI screens (Home, Config, Generation, History, Viewer)
  storage/       # Report persistence
  tools/         # Tools for AI agents (read-file, glob, grep, etc.)
  types/         # Shared TypeScript types
  utils/         # Utility functions
  cli.ts         # CLI entry (Clipanion)
  errors.ts      # Custom errors
bin/
  openreport.ts  # Binary entry point
```

## Important Patterns

### AI schema flexibility
AI agents don't reliably produce exact enum values. Zod schemas in `src/schemas/findings.ts` use `z.string().transform()` to normalize fuzzy values (e.g. severity, effort, category) instead of strict enums.

### Report extraction
When extracting `<report>` JSON from agent output, use `lastIndexOf("<report>")` — not a greedy regex like `([\s\S]*?)` — because agents may narrate about `<report>` tags in their reasoning. See `src/pipeline/runner.ts:extractJsonFromText()`.

### CLI providers
CLI providers (claude-code, gemini-cli, codex-cli) wrap CLI tools via subprocess. Detection logic is in `src/config/cli-detection.ts`, model proxy in `src/config/cli-model.ts`.

## Conventions

- **Runtime**: Bun only (not Node.js)
- **TypeScript**: Strict mode, no `any` unless absolutely necessary
- **Validation**: Zod schemas for all external data
- **UI**: Ink (React for terminal) + chalk for colors
- **Linting/Formatting**: Biome
- **CLI framework**: Clipanion

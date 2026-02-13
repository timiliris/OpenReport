import React from "react";
import { Box, Text } from "ink";
import { formatTokens, formatDuration } from "../../utils/format.js";
import { useTerminalSize } from "../../hooks/useTerminalSize.js";

interface ProgressSummaryProps {
  completed: number;
  total: number;
  tokens: { input: number; output: number };
  elapsed: number;
  estimatedTimeRemaining?: number;
  phase: string;
  phaseDetail?: string;
}

const PHASE_LABELS: Record<string, string> = {
  scanning: "Scanning project files...",
  classifying: "Detecting project type...",
  "pre-reading": "Reading project files...",
  analyzing: "Orchestrator analyzing project...",
  "running-agents": "Running analysis agents",
  combining: "Generating executive summary...",
  saving: "Saving report...",
  done: "Complete!",
};

export function ProgressSummary({
  completed,
  total,
  tokens,
  elapsed,
  estimatedTimeRemaining,
  phase,
  phaseDetail,
}: ProgressSummaryProps) {
  const { columns } = useTerminalSize();

  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Responsive bar width: use ~40% of terminal width, clamped between 15 and 60
  const barWidth = Math.max(15, Math.min(60, Math.floor((columns - 4) * 0.4)));
  const filled = Math.round((percentage / 100) * barWidth);
  const empty = barWidth - filled;

  const bar = "━".repeat(filled) + "╌".repeat(empty);
  const barColor = percentage === 100 ? "green" : "cyan";

  const phaseLabel = PHASE_LABELS[phase] || phase;
  const totalTokens = tokens.input + tokens.output;

  const isCompact = columns < 60;

  return (
    <Box flexDirection="column" gap={0}>
      {/* Phase indicator */}
      <Box flexDirection="row" gap={1}>
        <Text color={phase === "done" ? "green" : "cyan"} bold>
          {phase === "done" ? "✓" : "●"}
        </Text>
        <Text color={phase === "done" ? "green" : "white"}>{phaseLabel}</Text>
        {phaseDetail && (
          <Text color="gray" dimColor> {phaseDetail}</Text>
        )}
      </Box>

      {/* Progress bar */}
      <Box flexDirection="row" gap={1} marginTop={0}>
        <Text color={barColor}>{bar}</Text>
        <Text bold color={barColor}>
          {percentage}%
        </Text>
        <Text color="gray" dimColor>
          ({completed}/{total} agents)
        </Text>
      </Box>

      {/* Stats row */}
      <Box flexDirection="row" gap={isCompact ? 1 : 3} marginTop={0}>
        <Box gap={1}>
          <Text color="gray" dimColor>
            Tokens
          </Text>
          <Text color={totalTokens > 0 ? "yellow" : "gray"}>
            {formatTokens(totalTokens)}
          </Text>
        </Box>
        <Box gap={1}>
          <Text color="gray" dimColor>
            Elapsed
          </Text>
          <Text color="white">{formatDuration(elapsed)}</Text>
        </Box>
        {estimatedTimeRemaining !== undefined &&
          estimatedTimeRemaining > 0 && (
            <Box gap={1}>
              <Text color="gray" dimColor>
                ETA
              </Text>
              <Text color="white">
                ~{formatDuration(estimatedTimeRemaining * 1000)}
              </Text>
            </Box>
          )}
      </Box>
    </Box>
  );
}

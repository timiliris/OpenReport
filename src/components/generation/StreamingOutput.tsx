import { Box, Text } from "ink";
import Spinner from "ink-spinner";
import React from "react";
import { useTerminalSize } from "../../hooks/useTerminalSize.js";

interface AgentStreamInfo {
  agentId: string;
  agentName: string;
  text: string;
}

interface StreamingOutputProps {
  /** Per-agent stream data: Record<agentId, streamText> */
  agentStreams: Record<string, string>;
  /** Map of agentId to display name */
  agentNames: Record<string, string>;
  /** Maximum lines to show per agent panel */
  maxLinesPerAgent?: number;
  /** Available height for the streaming output area */
  availableHeight?: number;
}

/**
 * Displays live streaming output from multiple agents in separate panels.
 * When terminal is wide enough (>= 80 cols), panels are side-by-side.
 * When narrow, panels stack vertically.
 * Only shows panels for agents that have active stream text.
 */
export const StreamingOutput = React.memo(function StreamingOutput({
  agentStreams,
  agentNames,
  maxLinesPerAgent = 5,
  availableHeight,
}: StreamingOutputProps) {
  const { columns } = useTerminalSize();

  // Build the list of active agent streams
  const activeStreams: AgentStreamInfo[] = Object.entries(agentStreams)
    .filter(([_, text]) => text && text.trim().length > 0)
    .map(([agentId, text]) => ({
      agentId,
      agentName: agentNames[agentId] || agentId,
      text,
    }));

  if (activeStreams.length === 0) return null;

  // Determine layout: side-by-side if wide enough, otherwise stacked
  const MIN_PANEL_WIDTH = 38;
  const usableWidth = columns - 2; // Account for container padding
  const canFitSideBySide = activeStreams.length > 1 && usableWidth >= MIN_PANEL_WIDTH * 2 + 1;

  // If side-by-side, limit to max 3 panels across
  const maxPanelsAcross = canFitSideBySide
    ? Math.min(activeStreams.length, Math.floor(usableWidth / MIN_PANEL_WIDTH), 3)
    : 1;

  const panelWidth = canFitSideBySide ? Math.floor(usableWidth / maxPanelsAcross) : usableWidth;

  // Determine lines per panel based on available height
  const effectiveMaxLines = availableHeight
    ? Math.max(2, Math.min(maxLinesPerAgent, availableHeight - 3))
    : maxLinesPerAgent;

  // Group streams into rows for side-by-side rendering
  const rows: AgentStreamInfo[][] = [];
  for (let i = 0; i < activeStreams.length; i += maxPanelsAcross) {
    rows.push(activeStreams.slice(i, i + maxPanelsAcross));
  }

  return (
    <Box flexDirection="column" gap={0}>
      {rows.map((row) => (
        <Box key={row.map((stream) => stream.agentId).join(":")} flexDirection="row" gap={0}>
          {row.map((stream) => (
            <AgentPanel
              key={stream.agentId}
              agentName={stream.agentName}
              text={stream.text}
              width={panelWidth}
              maxLines={effectiveMaxLines}
            />
          ))}
        </Box>
      ))}
    </Box>
  );
});

interface AgentPanelProps {
  agentName: string;
  text: string;
  width: number;
  maxLines: number;
}

function AgentPanel({ agentName, text, width, maxLines }: AgentPanelProps) {
  // Extract the last N meaningful lines efficiently:
  // Instead of splitting the entire text, take only the tail portion
  // to avoid creating a huge array from the full accumulated stream.
  // We grab extra characters to account for potentially long or empty lines.
  const tailChars = maxLines * 200;
  const tail = text.length > tailChars ? text.slice(-tailChars) : text;
  const allLines = tail.split("\n").filter((l) => l.trim().length > 0);
  const lines = allLines.slice(-maxLines);

  // Content width accounts for border (2 chars) and padding (2 chars)
  const contentWidth = Math.max(10, width - 4);

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor="gray"
      width={width}
      paddingX={1}
      paddingY={0}
    >
      {/* Panel header with agent name and spinner */}
      <Box flexDirection="row" gap={1}>
        <Text color="cyan">
          <Spinner type="dots" />
        </Text>
        <Text color="cyan" bold>
          {agentName.length > contentWidth - 4
            ? agentName.slice(0, contentWidth - 7) + "..."
            : agentName}
        </Text>
      </Box>

      {/* Stream content */}
      {lines.map((line, i) => {
        const isLatest = i === lines.length - 1;
        const displayLine =
          line.length > contentWidth ? line.slice(0, contentWidth - 3) + "..." : line;
        return (
          <Text
            key={`${i}:${line}`}
            color={isLatest ? "white" : "gray"}
            dimColor={!isLatest}
            wrap="truncate"
          >
            {displayLine}
          </Text>
        );
      })}
    </Box>
  );
}

import { Box, Text } from "ink";
import Spinner from "ink-spinner";
import React from "react";
import type { AgentStatus } from "../../types/index.js";
import { formatDuration, truncate } from "../../utils/format.js";

interface AgentStatusItemProps {
  agent: AgentStatus;
  /** Available width for the row, used to compute responsive column widths */
  terminalWidth?: number;
}

export const AgentStatusItem = React.memo(function AgentStatusItem({
  agent,
  terminalWidth = 80,
}: AgentStatusItemProps) {
  const icon = getStatusIcon(agent.status);
  const color = getStatusColor(agent.status);

  // Calculate agent duration
  const duration = agent.startedAt
    ? (agent.completedAt || new Date()).getTime() - agent.startedAt.getTime()
    : 0;

  // Token display
  const tokenStr = agent.tokensUsed
    ? `${((agent.tokensUsed.input + agent.tokensUsed.output) / 1000).toFixed(1)}K`
    : "";

  // Responsive column widths
  const isCompact = terminalWidth < 60;
  const isNarrow = terminalWidth < 100;
  const nameWidth = isCompact ? 16 : isNarrow ? 20 : 26;
  const timeWidth = isCompact ? 6 : 8;
  const tokenWidth = isCompact ? 0 : 8; // Hide tokens in compact mode
  const statusMaxLen = isCompact
    ? 20
    : isNarrow
      ? 35
      : Math.max(20, terminalWidth - nameWidth - timeWidth - tokenWidth - 10);

  return (
    <Box flexDirection="row" gap={1}>
      {/* Status icon */}
      <Box width={2}>
        {agent.status === "running" ? (
          <Text color="cyan">
            <Spinner type="dots" />
          </Text>
        ) : (
          <Text color={color}>{icon}</Text>
        )}
      </Box>

      {/* Agent name */}
      <Box width={nameWidth}>
        <Text color={color} bold={agent.status === "running"}>
          {truncate(agent.agentName, nameWidth)}
        </Text>
      </Box>

      {/* Status message */}
      <Box flexGrow={1}>
        <Text
          color={agent.status === "running" ? "white" : "gray"}
          dimColor={agent.status !== "running"}
        >
          {agent.error
            ? truncate(agent.error, statusMaxLen)
            : agent.statusMessage
              ? truncate(agent.statusMessage, statusMaxLen)
              : ""}
        </Text>
      </Box>

      {/* Duration — always rendered to keep columns aligned with header */}
      <Box width={timeWidth} justifyContent="flex-end">
        {duration > 0 && (
          <Text color="gray" dimColor>
            {formatDuration(duration)}
          </Text>
        )}
      </Box>

      {/* Tokens — always rendered (when not compact) to keep columns aligned */}
      {!isCompact && (
        <Box width={tokenWidth} justifyContent="flex-end">
          {tokenStr ? (
            <Text color="gray" dimColor>
              {tokenStr}
            </Text>
          ) : null}
        </Box>
      )}
    </Box>
  );
});

function getStatusIcon(status: AgentStatus["status"]): string {
  switch (status) {
    case "pending":
      return "○";
    case "running":
      return "●";
    case "completed":
      return "✓";
    case "failed":
      return "✗";
    case "skipped":
      return "−";
  }
}

function getStatusColor(status: AgentStatus["status"]): string {
  switch (status) {
    case "pending":
      return "gray";
    case "running":
      return "cyan";
    case "completed":
      return "green";
    case "failed":
      return "red";
    case "skipped":
      return "gray";
  }
}

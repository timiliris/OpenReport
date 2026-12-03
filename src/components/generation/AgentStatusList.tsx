import { Box, Text } from "ink";
import React from "react";
import { useTerminalSize } from "../../hooks/useTerminalSize.js";
import type { AgentStatus } from "../../types/index.js";
import { AgentStatusItem } from "./AgentStatusItem.js";

interface AgentStatusListProps {
  agents: AgentStatus[];
}

export const AgentStatusList = React.memo(
  function AgentStatusList({ agents }: AgentStatusListProps) {
    const { columns } = useTerminalSize();

    if (agents.length === 0) return null;

    const isCompact = columns < 60;
    const isNarrow = columns < 100;
    const nameWidth = isCompact ? 16 : isNarrow ? 20 : 26;
    const timeWidth = isCompact ? 6 : 8;
    const tokenWidth = isCompact ? 0 : 8;

    return (
      <Box flexDirection="column" gap={0}>
        {/* Column headers */}
        <Box flexDirection="row" gap={1} marginBottom={0}>
          <Box width={2} />
          <Box width={nameWidth}>
            <Text color="gray" dimColor bold>
              AGENT
            </Text>
          </Box>
          <Box flexGrow={1}>
            <Text color="gray" dimColor bold>
              STATUS
            </Text>
          </Box>
          <Box width={timeWidth} justifyContent="flex-end">
            <Text color="gray" dimColor bold>
              TIME
            </Text>
          </Box>
          {!isCompact && (
            <Box width={tokenWidth} justifyContent="flex-end">
              <Text color="gray" dimColor bold>
                TOKENS
              </Text>
            </Box>
          )}
        </Box>

        {/* Agent rows */}
        {agents.map((agent) => (
          <AgentStatusItem key={agent.agentId} agent={agent} terminalWidth={columns} />
        ))}
      </Box>
    );
  },
  (prev, next) => {
    if (prev.agents.length !== next.agents.length) return false;
    return prev.agents.every((a, i) => {
      const b = next.agents[i];
      return (
        a.agentId === b.agentId &&
        a.status === b.status &&
        a.statusMessage === b.statusMessage &&
        a.tokensUsed === b.tokensUsed
      );
    });
  },
);

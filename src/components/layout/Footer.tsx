import React, { useMemo } from "react";
import { Box, Text } from "ink";
import { useTerminalSize } from "../../hooks/useTerminalSize.js";

interface FooterAction {
  key: string;
  label: string;
}

interface FooterProps {
  actions: FooterAction[];
  statusText?: string;
}

export const Footer = React.memo(function Footer({ actions, statusText }: FooterProps) {
  const { columns } = useTerminalSize();
  const separator = useMemo(() => "─".repeat(columns), [columns]);

  return (
    <Box flexDirection="column" width={columns}>
      <Box width={columns}>
        <Text color="gray" dimColor>
          {separator}
        </Text>
      </Box>
      <Box
        flexDirection="row"
        justifyContent="space-between"
        paddingX={1}
        width={columns}
      >
        <Box flexDirection="row" gap={2}>
          {actions.map((action) => (
            <Box key={action.key} gap={1}>
              <Text color="yellow" bold>
                [{action.key}]
              </Text>
              <Text color="gray">{action.label}</Text>
            </Box>
          ))}
        </Box>
        {statusText && (
          <Box>
            <Text color="gray" dimColor>
              {statusText}
            </Text>
          </Box>
        )}
      </Box>
    </Box>
  );
});

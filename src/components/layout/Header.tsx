import React, { useMemo } from "react";
import { Box, Text } from "ink";
import { useTerminalSize } from "../../hooks/useTerminalSize.js";

interface HeaderProps {
  modelName?: string;
  phase?: string;
}

export const Header = React.memo(function Header({ modelName, phase }: HeaderProps) {
  const { columns } = useTerminalSize();
  const separator = useMemo(() => "─".repeat(columns), [columns]);

  return (
    <Box flexDirection="column" width={columns}>
      <Box
        flexDirection="row"
        justifyContent="space-between"
        paddingX={1}
        width={columns}
      >
        <Box gap={1}>
          <Text bold color="magenta">
            OPENREPORT
          </Text>
          {phase && (
            <>
              <Text color="gray" dimColor>
                /
              </Text>
              <Text color="white">{phase}</Text>
            </>
          )}
        </Box>
        <Box gap={2}>
          {modelName && (
            <Text color="cyan" dimColor>
              {modelName}
            </Text>
          )}
        </Box>
      </Box>
      <Box width={columns}>
        <Text color="gray" dimColor>
          {separator}
        </Text>
      </Box>
    </Box>
  );
});

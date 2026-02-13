import React from "react";
import { Box } from "ink";
import type { ReactNode } from "react";
interface ContainerProps {
  children: ReactNode;
  padding?: number;
}

/**
 * Content container that fills the middle area between Header and Footer.
 * Uses flexGrow to take all remaining vertical space.
 */
export function Container({ children, padding = 1 }: ContainerProps) {
  return (
    <Box
      flexDirection="column"
      paddingX={padding}
      paddingY={0}
      flexGrow={1}
    >
      {children}
    </Box>
  );
}

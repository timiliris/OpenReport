import React from "react";
import { Box, Text } from "ink";
import type { ReportMetadata } from "../../types/index.js";
import { formatRelativeDate, formatDuration } from "../../utils/format.js";
import { getGradeTerminalColor } from "../../utils/grade-colors.js";

interface ReportCardProps {
  metadata: ReportMetadata;
  selected?: boolean;
}

export function ReportCard({ metadata, selected }: ReportCardProps) {
  const gradeColor = getGradeTerminalColor(metadata.grade || "");

  return (
    <Box flexDirection="row" gap={2}>
      <Text color={selected ? "yellow" : undefined}>
        {selected ? ">" : " "}
      </Text>
      <Text bold={selected} color={selected ? "white" : "gray"}>
        {metadata.type}
      </Text>
      <Text color={gradeColor as string}>[{metadata.grade || "?"}]</Text>
      <Text color="gray">{formatRelativeDate(metadata.createdAt)}</Text>
      <Text color="gray">{formatDuration(metadata.duration)}</Text>
      <Text color="gray" dimColor>
        {metadata.model}
      </Text>
    </Box>
  );
}

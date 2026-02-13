import React from "react";
import { Box, Text, useInput } from "ink";
import { Header } from "../components/layout/Header.js";
import { Footer } from "../components/layout/Footer.js";
import { AgentStatusList } from "../components/generation/AgentStatusList.js";
import { StreamingOutput } from "../components/generation/StreamingOutput.js";
import { ProgressSummary } from "../components/generation/ProgressSummary.js";
import { useTerminalSize } from "../hooks/useTerminalSize.js";
import { useReportGeneration } from "../hooks/useReportGeneration.js";
import { getReportFilePath } from "../storage/report-store.js";
import { openInBrowser } from "../report/open-browser.js";
import { REPORT_TYPES } from "../config/defaults.js";
import { formatDuration, formatTokens } from "../utils/format.js";
import { getGradeTerminalColor } from "../utils/grade-colors.js";
import type { LanguageModelV2 } from "@ai-sdk/provider";
import type { Screen } from "../types/index.js";
import type { OpenReportConfig } from "../config/schema.js";

interface GenerationScreenProps {
  projectRoot: string;
  reportType: string;
  model: LanguageModelV2;
  modelId: string;
  config: OpenReportConfig;
  onNavigate: (screen: Screen, params?: Record<string, string>) => void;
  generateTodoList?: boolean;
}

// Height consumed by header (2 lines: text + separator) and footer (2 lines: separator + text)
const CHROME_HEIGHT = 4;
// Height for progress summary area (3 lines: phase + bar + stats)
const PROGRESS_HEIGHT = 3;
// Height for title bar
const TITLE_HEIGHT = 1;

export function GenerationScreen({
  projectRoot,
  reportType,
  model,
  modelId,
  config,
  onNavigate,
  generateTodoList,
}: GenerationScreenProps) {
  const { columns, rows } = useTerminalSize();

  const {
    phase,
    phaseDetail,
    agents,
    agentStreams,
    tokens,
    elapsed,
    report,
    error,
    abort,
  } = useReportGeneration({ projectRoot, reportType, model, modelId, config, generateTodoList });

  const reportTypeName =
    REPORT_TYPES[reportType as keyof typeof REPORT_TYPES]?.name || reportType;

  useInput((input, key) => {
    if (key.escape) {
      abort();
      onNavigate("home");
    } else if (input === "v" && report) {
      onNavigate("viewer", { reportId: report.metadata.id });
    } else if (input === "o" && report) {
      getReportFilePath(projectRoot, report.metadata.id, ".html").then((htmlPath) => {
        if (htmlPath) openInBrowser(htmlPath);
      });
    }
  });

  const completedCount = agents.filter(
    (a) =>
      a.status === "completed" ||
      a.status === "failed" ||
      a.status === "skipped"
  ).length;

  const totalTokens = tokens.input + tokens.output;

  // Build agent name lookup for streaming panels
  const agentNames = React.useMemo(() => {
    const names: Record<string, string> = {};
    for (const agent of agents) {
      names[agent.agentId] = agent.agentName;
    }
    return names;
  }, [agents]);

  // Calculate available content height:
  // total rows - chrome (header/footer) - title - progress - padding
  const agentListHeight = agents.length + 1; // +1 for the header row
  const contentHeight = rows - CHROME_HEIGHT - TITLE_HEIGHT - 2; // 2 for padding
  const streamingAvailableHeight = Math.max(
    3,
    contentHeight - agentListHeight - PROGRESS_HEIGHT - 2
  );

  const actions = React.useMemo(
    () =>
      report
        ? [
            { key: "v", label: "View Report" },
            { key: "o", label: "Open in Browser" },
            { key: "esc", label: "Back" },
          ]
        : [{ key: "esc", label: "Cancel" }],
    [report],
  );

  const statusText = React.useMemo(
    () =>
      !report && !error
        ? `${formatDuration(elapsed)} | ${formatTokens(totalTokens)} tokens`
        : undefined,
    [report, error, elapsed, totalTokens],
  );

  // Phase label for header
  const phaseLabel =
    phase === "done"
      ? "Complete"
      : phase === "running-agents"
        ? reportTypeName
        : phase === "generating-todo"
          ? "Generating Todo List"
          : phase === "error"
            ? "Error"
            : reportTypeName;

  return (
    <Box flexDirection="column" width={columns} height={rows}>
      {/* Header pinned at top */}
      <Header modelName={modelId} phase={phaseLabel} />

      {/* Main content area fills the middle */}
      <Box
        flexDirection="column"
        flexGrow={1}
        paddingX={1}
        paddingY={0}
      >
        {error ? (
          /* Error state */
          <Box flexDirection="column" paddingY={1} gap={1}>
            <Box gap={1}>
              <Text color="red" bold>
                ✗ Error
              </Text>
            </Box>
            <Box
              borderStyle="round"
              borderColor="red"
              paddingX={1}
              paddingY={0}
            >
              <Text color="red" wrap="wrap">
                {error}
              </Text>
            </Box>
            <Text color="gray">
              Check your provider configuration and try again.
            </Text>
          </Box>
        ) : report ? (
          /* Complete state */
          <Box flexDirection="column" paddingY={1} gap={1}>
            <Box gap={1}>
              <Text color="green" bold>
                ✓ Report generated successfully
              </Text>
            </Box>

            <Box flexDirection="column" gap={0}>
              <Box gap={1}>
                <Text color="gray" dimColor>
                  ID:
                </Text>
                <Text>{report.metadata.id}</Text>
              </Box>
              <Box gap={1}>
                <Text color="gray" dimColor>
                  Grade:
                </Text>
                <Text
                  bold
                  color={getGradeTerminalColor(report.metadata.grade || "B")}
                >
                  {report.metadata.grade || "—"}
                </Text>
              </Box>
              <Box gap={1}>
                <Text color="gray" dimColor>
                  Duration:
                </Text>
                <Text>{formatDuration(elapsed)}</Text>
              </Box>
              <Box gap={1}>
                <Text color="gray" dimColor>
                  Tokens:
                </Text>
                <Text>{formatTokens(totalTokens)}</Text>
              </Box>
              {report.findingSummary && (
                <Box gap={2} marginTop={1}>
                  {report.findingSummary.critical > 0 && (
                    <Text color="red" bold>
                      {report.findingSummary.critical} critical
                    </Text>
                  )}
                  {report.findingSummary.warning > 0 && (
                    <Text color="yellow">
                      {report.findingSummary.warning} warnings
                    </Text>
                  )}
                  {report.findingSummary.info > 0 && (
                    <Text color="cyan">
                      {report.findingSummary.info} info
                    </Text>
                  )}
                  {report.findingSummary.suggestion > 0 && (
                    <Text color="green">
                      {report.findingSummary.suggestion} suggestions
                    </Text>
                  )}
                </Box>
              )}
            </Box>

            {agents.length > 0 && <AgentStatusList agents={agents} />}
          </Box>
        ) : (
          /* In-progress state */
          <Box flexDirection="column" paddingY={0} gap={0}>
            {/* Agent status list */}
            {agents.length > 0 && <AgentStatusList agents={agents} />}

            {/* Per-agent streaming output panels */}
            {Object.keys(agentStreams).length > 0 && (
              <Box marginTop={1}>
                <StreamingOutput
                  agentStreams={agentStreams}
                  agentNames={agentNames}
                  maxLinesPerAgent={Math.max(
                    2,
                    Math.min(6, streamingAvailableHeight - 2)
                  )}
                  availableHeight={streamingAvailableHeight}
                />
              </Box>
            )}

            {/* Progress summary pinned above footer */}
            <Box marginTop={1}>
              <ProgressSummary
                completed={completedCount}
                total={agents.length || 1}
                tokens={tokens}
                elapsed={elapsed}
                phase={phase}
                phaseDetail={phaseDetail}
              />
            </Box>
          </Box>
        )}
      </Box>

      {/* Footer pinned at bottom */}
      <Footer
        actions={actions}
        statusText={statusText}
      />
    </Box>
  );
}

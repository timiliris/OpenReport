import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import { Header } from "../components/layout/Header.js";
import { Footer } from "../components/layout/Footer.js";
import { Container } from "../components/layout/Container.js";
import { REPORT_TYPES } from "../config/defaults.js";
import { detectProject } from "../utils/project-detector.js";
import { listReports } from "../storage/report-store.js";
import { useTerminalSize } from "../hooks/useTerminalSize.js";
import type { ProjectClassification, Screen } from "../types/index.js";
import type { OpenReportConfig } from "../config/schema.js";

interface HomeScreenProps {
  projectRoot: string;
  modelName: string;
  config: OpenReportConfig;
  onNavigate: (screen: Screen, params?: Record<string, string>) => void;
  onQuit: () => void;
}

const menuItems = [
  ...Object.values(REPORT_TYPES).map((rt) => ({
    id: rt.id,
    label: rt.name,
    description: rt.description,
    type: "report" as const,
  })),
  { id: "separator", label: "─────", description: "", type: "separator" as const },
  { id: "history", label: "View Past Reports", description: "", type: "action" as const },
  { id: "settings", label: "Settings", description: "", type: "action" as const },
];

export function HomeScreen({
  projectRoot,
  modelName,
  config,
  onNavigate,
  onQuit,
}: HomeScreenProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [classification, setClassification] =
    useState<ProjectClassification | null>(null);
  const [reportCount, setReportCount] = useState(0);
  const [todoListEnabled, setTodoListEnabled] = useState(config.features?.todoList ?? false);

  useEffect(() => {
    detectProject(projectRoot).then(setClassification).catch(() => setClassification(null));
    listReports(projectRoot).then((reports) => setReportCount(reports.length));
  }, [projectRoot]);

  const selectableItems = menuItems.filter((item) => item.type !== "separator");

  useInput((input, key) => {
    if (key.upArrow) {
      setSelectedIndex((prev) => Math.max(0, prev - 1));
    } else if (key.downArrow) {
      setSelectedIndex((prev) =>
        Math.min(selectableItems.length - 1, prev + 1)
      );
    } else if (input === "t") {
      setTodoListEnabled((prev) => !prev);
    } else if (key.return) {
      const item = selectableItems[selectedIndex];
      if (item.type === "report") {
        onNavigate("generation", { reportType: item.id, todoList: todoListEnabled ? "true" : "false" });
      } else if (item.id === "history") {
        onNavigate("history");
      } else if (item.id === "settings") {
        onNavigate("config");
      }
    } else if (input === "c") {
      onNavigate("config");
    } else if (input === "q") {
      onQuit();
    }
  });

  const projectInfo = classification
    ? `${classification.framework || classification.language}${classification.language === "typescript" ? " + TypeScript" : ""}`
    : "Detecting...";

  const { columns, rows } = useTerminalSize();
  let selectableIdx = 0;

  return (
    <Box flexDirection="column" width={columns} height={rows}>
      <Header modelName={modelName} />

      <Container>
        <Box paddingY={0}>
          <Text color="gray">
            {projectRoot} ({projectInfo})
          </Text>
        </Box>

        <Box
          flexDirection="column"
          paddingY={1}
          borderStyle="single"
          borderColor="gray"
          paddingX={1}
        >
          {menuItems.map((item) => {
            if (item.type === "separator") {
              return (
                <Text key={item.id} color="gray">
                  {item.label}
                </Text>
              );
            }

            const currentIdx = selectableIdx++;
            const isSelected = currentIdx === selectedIndex;
            const label =
              item.id === "history"
                ? `${item.label} (${reportCount})`
                : item.label;

            return (
              <Box key={item.id} flexDirection="row" gap={1}>
                <Text color={isSelected ? "yellow" : "gray"}>
                  {isSelected ? ">" : " "}
                </Text>
                <Text bold={isSelected} color={isSelected ? "white" : undefined}>
                  {label}
                </Text>
              </Box>
            );
          })}
        </Box>
      </Container>

      <Footer
        actions={[
          { key: "enter", label: "Select" },
          { key: "t", label: `Todo ${todoListEnabled ? "ON" : "OFF"}` },
          { key: "c", label: "Config" },
          { key: "q", label: "Quit" },
        ]}
      />
    </Box>
  );
}

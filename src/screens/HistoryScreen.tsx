import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import { Header } from "../components/layout/Header.js";
import { Footer } from "../components/layout/Footer.js";
import { Container } from "../components/layout/Container.js";
import { ReportCard } from "../components/report/ReportCard.js";
import { listReports, deleteReport } from "../storage/report-store.js";
import { useTerminalSize } from "../hooks/useTerminalSize.js";
import type { ReportMetadata, Screen } from "../types/index.js";

interface HistoryScreenProps {
  projectRoot: string;
  onNavigate: (screen: Screen, params?: Record<string, string>) => void;
}

export function HistoryScreen({
  projectRoot,
  onNavigate,
}: HistoryScreenProps) {
  const [reports, setReports] = useState<ReportMetadata[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    listReports(projectRoot, 50).then(setReports);
  }, [projectRoot]);

  useInput((input, key) => {
    if (confirmDelete) {
      if (input === "y" || input === "Y") {
        const report = reports[selectedIndex];
        if (report) {
          deleteReport(projectRoot, report.id).then(() =>
            listReports(projectRoot, 50).then((updated) => {
              setReports(updated);
              setSelectedIndex(Math.min(selectedIndex, updated.length - 1));
            })
          );
        }
        setConfirmDelete(false);
      } else {
        setConfirmDelete(false);
      }
      return;
    }

    if (key.upArrow) {
      setSelectedIndex((prev) => Math.max(0, prev - 1));
    } else if (key.downArrow) {
      setSelectedIndex((prev) => Math.min(reports.length - 1, prev + 1));
    } else if (key.return) {
      const report = reports[selectedIndex];
      if (report) {
        onNavigate("viewer", { reportId: report.id });
      }
    } else if (input === "d") {
      if (reports.length > 0) {
        setConfirmDelete(true);
      }
    } else if (key.escape || input === "q") {
      onNavigate("home");
    }
  });

  const { columns, rows } = useTerminalSize();

  return (
    <Box flexDirection="column" width={columns} height={rows}>
      <Header />

      <Container>
        <Text bold>Past Reports</Text>

        {reports.length === 0 ? (
          <Box paddingY={1}>
            <Text color="gray">No reports found. Generate your first report from the home screen.</Text>
          </Box>
        ) : (
          <Box flexDirection="column" paddingY={1}>
            {reports.map((report, i) => (
              <ReportCard
                key={report.id}
                metadata={report}
                selected={i === selectedIndex}
              />
            ))}
          </Box>
        )}

        {confirmDelete && (
          <Box paddingY={1}>
            <Text color="red">
              Delete this report? (y/n)
            </Text>
          </Box>
        )}
      </Container>

      <Footer
        actions={[
          { key: "enter", label: "View" },
          { key: "d", label: "Delete" },
          { key: "esc", label: "Back" },
        ]}
      />
    </Box>
  );
}

import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import { Header } from "../components/layout/Header.js";
import { Footer } from "../components/layout/Footer.js";
import { Container } from "../components/layout/Container.js";
import { ScrollableView } from "../components/report/ScrollableView.js";
import { renderMarkdown } from "../components/report/MarkdownRenderer.js";
import { loadReport, getReportFilePath } from "../storage/report-store.js";
import { openInBrowser } from "../report/open-browser.js";
import { useTerminalSize } from "../hooks/useTerminalSize.js";
import type { Screen } from "../types/index.js";

interface ViewerScreenProps {
  projectRoot: string;
  reportId: string;
  onNavigate: (screen: Screen, params?: Record<string, string>) => void;
}

export function ViewerScreen({
  projectRoot,
  reportId,
  onNavigate,
}: ViewerScreenProps) {
  const { columns, rows } = useTerminalSize();
  const [content, setContent] = useState<string | null>(null);
  const [rendered, setRendered] = useState<string>("");

  useEffect(() => {
    loadReport(projectRoot, reportId).then((md) => {
      if (md) {
        setContent(md);
        setRendered(renderMarkdown(md));
      }
    });
  }, [projectRoot, reportId, columns]);

  useInput((input) => {
    if (input === "o") {
      getReportFilePath(projectRoot, reportId, ".html").then((htmlPath) => {
        if (htmlPath) openInBrowser(htmlPath);
      });
    }
  });

  if (!content) {
    return (
      <Box flexDirection="column" width={columns} height={rows}>
        <Header />
        <Container>
          <Text color="red">Report not found: {reportId}</Text>
        </Container>
        <Footer actions={[{ key: "esc", label: "Back" }]} />
      </Box>
    );
  }

  // Available height for scrollable content: total rows - header(2) - footer(2) - padding(2)
  const viewHeight = rows - 6;

  return (
    <Box flexDirection="column" width={columns} height={rows}>
      <Header />

      <Container>
        <ScrollableView
          content={rendered}
          height={viewHeight}
          onExit={() => onNavigate("home")}
        />
      </Container>

      <Footer
        actions={[
          { key: "↑↓", label: "Scroll" },
          { key: "/", label: "Search" },
          { key: "o", label: "Browser" },
          { key: "q", label: "Back" },
        ]}
      />
    </Box>
  );
}

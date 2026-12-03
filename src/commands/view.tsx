import { render } from "ink";
import React from "react";
import { ViewerScreen } from "../screens/ViewerScreen.js";
import { listReports, loadReport } from "../storage/report-store.js";
import type { Screen } from "../types/index.js";

export interface ViewOptions {
  raw?: boolean;
}

export async function runView(projectRoot: string, reportId: string, options: ViewOptions = {}) {
  // If no exact ID, try to find a match
  const reports = await listReports(projectRoot);
  const match = reports.find((r) => r.id === reportId || r.id.startsWith(reportId));

  if (!match) {
    const available =
      reports.length > 0
        ? `\nAvailable reports:\n${reports
            .slice(0, 5)
            .map((r) => `  ${r.id} - ${r.type}`)
            .join("\n")}`
        : "";
    throw new Error(`Report not found: ${reportId}${available}`);
  }

  const content = await loadReport(projectRoot, match.id);
  if (!content) {
    throw new Error(`Could not load report: ${match.id}`);
  }

  if (options.raw) {
    console.log(content);
    return;
  }

  // Render TUI viewer
  const app = render(
    <ViewerScreen
      projectRoot={projectRoot}
      reportId={match.id}
      onNavigate={(_screen: Screen) => {
        // In standalone view mode, just exit
        app.unmount();
      }}
    />,
  );

  await app.waitUntilExit();
}

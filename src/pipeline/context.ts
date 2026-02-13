import { safeReadFileAsync } from "../utils/file-utils.js";
import * as path from "path";
import type {
  FileTreeNode,
  ProjectClassification,
} from "../types/index.js";
import type { BaseTools, ExtendedTools } from "../tools/index.js";

// ── Shared context for all agents ────────────────────────────────────────

export interface SharedContext {
  classification: ProjectClassification;
  fileTreeString: string;
  fileTree: FileTreeNode[];
  fileContents: Map<string, string>;  // relPath → content (pre-read)
  contextInfo: string;                // formatted project info
  orchestratorAnalysis: string;       // global project analysis from orchestrator agent
  baseTools?: BaseTools;              // pre-created base tools (shared across agents)
  extendedTools?: ExtendedTools;      // pre-created extended tools (shared across agents)
  agentFilePaths?: Map<string, string[]>; // agentId → relevant file paths (cached)
}

// ── Pre-read all files into shared context ──────────────────────────────

export async function preReadAllFiles(
  projectRoot: string,
  filePaths: string[],
  maxFiles: number = 30,
  maxCharsPerFile: number = 8000,
  fileSizes?: Map<string, number>
): Promise<Map<string, string>> {
  const contents = new Map<string, string>();

  const candidates = filePaths.slice(0, maxFiles * 2);

  const sorted = candidates
    .map((p) => ({ path: p, size: fileSizes?.get(p) ?? 0 }))
    .filter((r) => r.size > 0)
    .sort((a, b) => a.size - b.size)
    .slice(0, maxFiles);

  // Read all selected files in parallel
  const readResults = await Promise.all(
    sorted.map(async ({ path: relPath }) => {
      const content = await safeReadFileAsync(path.join(projectRoot, relPath));
      return { path: relPath, content };
    })
  );
  for (const { path: relPath, content } of readResults) {
    if (content) {
      if (content.length > maxCharsPerFile) {
        const newlineIdx = content.lastIndexOf('\n', maxCharsPerFile);
        const cutoff = newlineIdx > 0 ? newlineIdx : maxCharsPerFile;
        contents.set(relPath, content.slice(0, cutoff) + "\n... (truncated)");
      } else {
        contents.set(relPath, content);
      }
    }
  }
  return contents;
}

// ── Build formatted context info string ─────────────────────────────────

export function buildContextInfo(
  classification: ProjectClassification,
  fileTreeString: string,
  relevantFiles: string[]
): string {
  return `
## Project Info
- Language: ${classification.language}
- Framework: ${classification.framework || "none"}
- Type: ${classification.projectType}
- Build Tool: ${classification.buildTool || "none"}
- Package Manager: ${classification.packageManager || "unknown"}
- Has Tests: ${classification.hasTests}
- Has CI: ${classification.hasCI}

## File Tree
${fileTreeString}

## Relevant Files for Analysis
${relevantFiles.slice(0, 50).join("\n")}
`;
}

// ── Build pre-loaded file content block for agent prompts ───────────────

export function buildFileContentBlock(
  sharedContext: SharedContext,
  agentRelevantPaths: string[]
): string {
  const parts: string[] = [];
  for (const relPath of agentRelevantPaths) {
    const content = sharedContext.fileContents.get(relPath);
    if (content) {
      parts.push(`### ${relPath}\n\`\`\`\n${content}\n\`\`\``);
    }
  }
  if (parts.length === 0) return "";

  return `## Pre-loaded Source Files (${parts.length} files)
> IMPORTANT: These files have already been read for you. Do NOT re-read them with tools.
> Only use readFile/glob/grep for files NOT listed below.

${parts.join("\n\n")}`;
}

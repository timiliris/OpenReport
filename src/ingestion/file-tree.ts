import * as fs from "fs";
import * as path from "path";
import { loadGitignore } from "../tools/shared-ignore.js";
import type { FileTreeNode } from "../types/index.js";
import { debugLog } from "../utils/debug.js";

const LANGUAGE_MAP: Record<string, string> = {
  ".ts": "typescript",
  ".tsx": "typescript",
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".py": "python",
  ".rb": "ruby",
  ".go": "go",
  ".rs": "rust",
  ".java": "java",
  ".kt": "kotlin",
  ".swift": "swift",
  ".cs": "csharp",
  ".cpp": "cpp",
  ".c": "c",
  ".h": "c",
  ".php": "php",
  ".vue": "vue",
  ".svelte": "svelte",
  ".html": "html",
  ".css": "css",
  ".scss": "scss",
  ".less": "less",
  ".json": "json",
  ".yaml": "yaml",
  ".yml": "yaml",
  ".toml": "toml",
  ".xml": "xml",
  ".md": "markdown",
  ".sql": "sql",
  ".sh": "shell",
  ".bash": "shell",
  ".dockerfile": "docker",
};

const ALWAYS_IGNORE = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".nuxt",
  "coverage",
  ".cache",
  "__pycache__",
  ".turbo",
  ".vercel",
  ".output",
  ".svelte-kit",
  ".parcel-cache",
  "vendor",
  "target",
]);

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".ico",
  ".svg",
  ".webp",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".otf",
  ".zip",
  ".tar",
  ".gz",
  ".bz2",
  ".7z",
  ".rar",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".bin",
  ".mp3",
  ".mp4",
  ".wav",
  ".avi",
  ".mov",
  ".mkv",
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".lock",
]);

const LARGE_FILE_THRESHOLD = 50_000; // 50KB

export function detectLanguage(filePath: string): string | undefined {
  const ext = path.extname(filePath).toLowerCase();
  if (LANGUAGE_MAP[ext]) return LANGUAGE_MAP[ext];

  const basename = path.basename(filePath).toLowerCase();
  if (basename === "dockerfile") return "docker";
  if (basename === "makefile") return "make";
  if (basename === "rakefile") return "ruby";
  if (basename === "gemfile") return "ruby";
  if (basename === "cmakelists.txt") return "cmake";

  return undefined;
}

export interface BuildFileTreeOptions {
  maxDepth?: number;
  extraIgnore?: string[];
  maxFileSize?: number;
}

export async function buildFileTree(
  projectRoot: string,
  options: BuildFileTreeOptions = {},
): Promise<FileTreeNode[]> {
  const { maxDepth = 10, extraIgnore = [], maxFileSize = LARGE_FILE_THRESHOLD } = options;
  const ig = await loadGitignore(projectRoot);
  if (extraIgnore.length > 0) {
    ig.add(extraIgnore);
  }

  async function walk(dir: string, depth: number): Promise<FileTreeNode[]> {
    if (depth >= maxDepth) return [];

    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch (e) {
      debugLog("fileTree:readdir", e);
      return [];
    }

    // Separate entries into directories and files after applying skip filters
    const dirEntries: Array<{
      entry: (typeof entries)[0];
      fullPath: string;
      relativePath: string;
    }> = [];
    const fileEntries: Array<{
      entry: (typeof entries)[0];
      fullPath: string;
      relativePath: string;
    }> = [];

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const relativePath = path.relative(projectRoot, fullPath).replace(/\\/g, "/");

      // Skip always-ignored dirs
      if (entry.isDirectory() && ALWAYS_IGNORE.has(entry.name)) continue;

      // Skip hidden files (except important dotfiles)
      if (
        entry.name.startsWith(".") &&
        !entry.name.startsWith(".env") &&
        entry.name !== ".eslintrc.js" &&
        entry.name !== ".prettierrc"
      ) {
        continue;
      }

      // Check gitignore
      if (ig.ignores(relativePath)) continue;

      if (entry.isDirectory()) {
        dirEntries.push({ entry, fullPath, relativePath });
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (BINARY_EXTENSIONS.has(ext)) continue;
        fileEntries.push({ entry, fullPath, relativePath });
      }
    }

    // Stat all files in parallel
    const fileNodes = await Promise.all(
      fileEntries.map(async ({ entry, fullPath, relativePath }) => {
        let size: number | undefined;
        try {
          const stat = await fs.promises.stat(fullPath);
          size = stat.size;
        } catch (e) {
          debugLog("fileTree:stat", e);
        }
        return {
          name: entry.name,
          path: relativePath,
          type: "file" as const,
          language: detectLanguage(entry.name),
          size,
          isLarge: size !== undefined && size > maxFileSize,
        };
      }),
    );

    // Recurse into directories in parallel
    const dirNodes: FileTreeNode[] = await Promise.all(
      dirEntries.map(async ({ entry, fullPath, relativePath }) => ({
        name: entry.name,
        path: relativePath,
        type: "directory" as const,
        children: await walk(fullPath, depth + 1),
      })),
    );

    const nodes: FileTreeNode[] = [...dirNodes, ...fileNodes];

    return nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  return walk(projectRoot, 0);
}

export function flattenFileTree(nodes: FileTreeNode[]): FileTreeNode[] {
  const flat: FileTreeNode[] = [];
  function recurse(list: FileTreeNode[]) {
    for (const node of list) {
      if (node.type === "file") {
        flat.push(node);
      }
      if (node.children) {
        recurse(node.children);
      }
    }
  }
  recurse(nodes);
  return flat;
}

export function fileTreeToString(nodes: FileTreeNode[], prefix = ""): string {
  const lines: string[] = [];
  buildTreeLines(nodes, prefix, lines);
  return lines.join("");
}

function buildTreeLines(nodes: FileTreeNode[], prefix: string, lines: string[]): void {
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const isLast = i === nodes.length - 1;
    const connector = isLast ? "└── " : "├── ";
    const sizeInfo = node.isLarge ? ` (${((node.size || 0) / 1024).toFixed(1)}KB)` : "";

    lines.push(`${prefix}${connector}${node.name}${sizeInfo}\n`);

    if (node.children && node.children.length > 0) {
      const childPrefix = prefix + (isLast ? "    " : "│   ");
      buildTreeLines(node.children, childPrefix, lines);
    }
  }
}

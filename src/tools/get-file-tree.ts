import { tool } from "ai";
import { z } from "zod";
import * as fs from "fs";
import * as path from "path";
import { debugLog } from "../utils/debug.js";
import { resolveAndValidatePath } from "../utils/file-utils.js";

const IGNORE_DIRS = new Set([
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
]);

const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg",
  ".woff", ".woff2", ".ttf", ".eot",
  ".zip", ".tar", ".gz",
  ".exe", ".dll", ".so", ".dylib",
  ".mp3", ".mp4", ".wav", ".avi",
  ".pdf", ".doc", ".docx",
]);

interface TreeNode {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: TreeNode[];
  size?: number;
}

async function buildTree(
  dir: string,
  projectRoot: string,
  maxDepth: number,
  currentDepth: number = 0
): Promise<TreeNode[]> {
  if (currentDepth >= maxDepth) return [];

  try {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    const nodes: TreeNode[] = [];

    for (const entry of entries) {
      if (entry.name.startsWith(".") && entry.name !== ".env.example") continue;
      if (IGNORE_DIRS.has(entry.name)) continue;

      const fullPath = path.join(dir, entry.name);
      const relativePath = path.relative(projectRoot, fullPath);

      if (entry.isDirectory()) {
        const children = await buildTree(
          fullPath,
          projectRoot,
          maxDepth,
          currentDepth + 1
        );
        nodes.push({
          name: entry.name,
          path: relativePath.replace(/\\/g, "/"),
          type: "directory",
          children,
        });
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (BINARY_EXTENSIONS.has(ext)) continue;

        let size: number | undefined;
        try {
          size = (await fs.promises.stat(fullPath)).size;
        } catch (e) {
          debugLog("getFileTree:stat", e);
        }

        nodes.push({
          name: entry.name,
          path: relativePath.replace(/\\/g, "/"),
          type: "file",
          size,
        });
      }
    }

    return nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  } catch {
    return [];
  }
}

function treeToString(nodes: TreeNode[], prefix = ""): string {
  let result = "";
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const isLast = i === nodes.length - 1;
    const connector = isLast ? "└── " : "├── ";
    const sizeStr =
      node.size && node.size > 50000
        ? ` (${(node.size / 1024).toFixed(1)}KB)`
        : "";

    result += `${prefix}${connector}${node.name}${sizeStr}\n`;

    if (node.children && node.children.length > 0) {
      const childPrefix = prefix + (isLast ? "    " : "│   ");
      result += treeToString(node.children, childPrefix);
    }
  }
  return result;
}

export function createGetFileTreeTool(projectRoot: string) {
  return tool({
    description:
      "Get the complete file tree of the project. Excludes node_modules, .git, dist, and binary files. Shows file sizes for large files.",
    inputSchema: z.object({
      maxDepth: z
        .number()
        .optional()
        .describe("Maximum directory depth (default: 6)"),
      path: z
        .string()
        .optional()
        .describe("Subdirectory to start from (default: project root)"),
    }),
    execute: async ({ maxDepth = 6, path: subPath }) => {
      let startDir: string;
      if (subPath) {
        const validated = resolveAndValidatePath(projectRoot, subPath);
        if (!validated) {
          return { error: "Path is outside project root" };
        }
        startDir = validated;
      } else {
        startDir = projectRoot;
      }

      const tree = await buildTree(startDir, projectRoot, maxDepth);
      const treeString = treeToString(tree);

      return {
        tree: treeString,
        rootPath: subPath || ".",
      };
    },
  });
}

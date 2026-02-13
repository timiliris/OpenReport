import { tool } from "ai";
import { z } from "zod";
import { execFileSync } from "child_process";

function runGit(args: string[], cwd: string): string {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf-8",
      timeout: 10_000,
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch {
    return "";
  }
}

export function createGetGitInfoTool(projectRoot: string) {
  return tool({
    description:
      "Get git information about the project: recent commits, branches, most-changed files, and contributors.",
    inputSchema: z.object({
      type: z
        .enum(["summary", "recent-commits", "file-frequency", "contributors"])
        .describe("Type of git information to retrieve"),
      limit: z
        .number()
        .optional()
        .describe("Number of results to return (default: 20)"),
    }),
    execute: async ({ type, limit = 20 }) => {
      // Check if it's a git repo
      const isGit = runGit(["rev-parse", "--is-inside-work-tree"], projectRoot);
      if (isGit !== "true") {
        return { error: "Not a git repository" };
      }

      switch (type) {
        case "summary": {
          const branch = runGit(["branch", "--show-current"], projectRoot);
          const commitCount = runGit(
            ["rev-list", "--count", "HEAD"],
            projectRoot
          );
          const lastCommit = runGit(
            ["log", "-1", "--format=%H %s (%ar)"],
            projectRoot
          );
          const remoteUrl = runGit(
            ["config", "--get", "remote.origin.url"],
            projectRoot
          );
          const branches = runGit(["branch", "-a", "--list"], projectRoot)
            .split("\n")
            .filter(Boolean).length;

          return {
            currentBranch: branch,
            totalCommits: parseInt(commitCount) || 0,
            lastCommit,
            remoteUrl,
            branchCount: branches,
          };
        }

        case "recent-commits": {
          const log = runGit(
            ["log", `-${limit}`, "--format=%h|%s|%an|%ar"],
            projectRoot
          );
          const commits = log
            .split("\n")
            .filter(Boolean)
            .map((line) => {
              const [hash, subject, author, date] = line.split("|");
              return { hash, subject, author, date };
            });
          return { commits };
        }

        case "file-frequency": {
          const raw = runGit(
            ["log", "--pretty=format:", "--name-only", `-${Math.min(limit * 5, 500)}`],
            projectRoot
          );
          // Count occurrences of each file path in JS instead of shell pipes
          const counts = new Map<string, number>();
          for (const line of raw.split("\n")) {
            const name = line.trim();
            if (name) {
              counts.set(name, (counts.get(name) || 0) + 1);
            }
          }
          const files = [...counts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, limit)
            .map(([file, changes]) => ({ file, changes }));
          return { mostChangedFiles: files };
        }

        case "contributors": {
          const result = runGit(
            ["shortlog", "-sn", "--no-merges", "HEAD"],
            projectRoot
          );
          const contributors = result
            .split("\n")
            .filter(Boolean)
            .slice(0, limit)
            .map((line) => {
              const trimmed = line.trim();
              const tabIdx = trimmed.indexOf("\t");
              return {
                name: trimmed.slice(tabIdx + 1),
                commits: parseInt(trimmed.slice(0, tabIdx)) || 0,
              };
            });
          return { contributors };
        }
      }
    },
  });
}

import { createGetFileTreeTool } from "./get-file-tree.js";
import { createGetGitInfoTool } from "./get-git-info.js";
import { createGlobTool } from "./glob.js";
import { createGrepTool } from "./grep.js";
import { createListDirectoryTool } from "./list-directory.js";
import { createReadFileTool } from "./read-file.js";
import { createReadPackageJsonTool } from "./read-package-json.js";
import { createRunCommandTool } from "./run-command.js";

export function createBaseTools(projectRoot: string) {
  return {
    readFile: createReadFileTool(projectRoot),
    glob: createGlobTool(projectRoot),
    grep: createGrepTool(projectRoot),
    listDirectory: createListDirectoryTool(projectRoot),
    getFileTree: createGetFileTreeTool(projectRoot),
    readPackageJson: createReadPackageJsonTool(projectRoot),
  };
}

export function createExtendedTools(projectRoot: string) {
  return {
    ...createBaseTools(projectRoot),
    getGitInfo: createGetGitInfoTool(projectRoot),
    runCommand: createRunCommandTool(projectRoot),
  };
}

export type BaseTools = ReturnType<typeof createBaseTools>;
export type ExtendedTools = ReturnType<typeof createExtendedTools>;

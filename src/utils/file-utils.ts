import * as fs from "fs";
import * as path from "path";
import { debugLog } from "./debug.js";

export function safeReadFile(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch (e) {
    debugLog("file:safeReadFile", e);
    return null;
  }
}

export async function safeReadFileAsync(filePath: string): Promise<string | null> {
  try {
    return await fs.promises.readFile(filePath, "utf-8");
  } catch (e) {
    debugLog("file:safeReadFileAsync", e);
    return null;
  }
}

export function ensureDir(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true });
}

export function isInsidePath(child: string, parent: string): boolean {
  try {
    const resolvedChild = fs.realpathSync(path.resolve(child));
    const resolvedParent = fs.realpathSync(path.resolve(parent));
    return resolvedChild.startsWith(resolvedParent + path.sep) || resolvedChild === resolvedParent;
  } catch {
    return false;
  }
}

export function resolveAndValidatePath(projectRoot: string, userPath: string): string | null {
  const resolved = path.resolve(projectRoot, userPath);
  if (!isInsidePath(resolved, projectRoot)) {
    return null;
  }
  return resolved;
}

export function getProjectName(projectRoot: string): string {
  // Try package.json name first
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(projectRoot, "package.json"), "utf-8")
    );
    if (pkg.name) return pkg.name;
  } catch (e) {
    debugLog("file:readPackageJson", e);
  }

  // Fallback to directory name
  return path.basename(projectRoot);
}

export function fileSize(filePath: string): number {
  try {
    return fs.statSync(filePath).size;
  } catch (e) {
    debugLog("file:stat", e);
    return 0;
  }
}

export async function fileSizeAsync(filePath: string): Promise<number> {
  try {
    const stat = await fs.promises.stat(filePath);
    return stat.size;
  } catch (e) {
    debugLog("file:statAsync", e);
    return 0;
  }
}

import { type ChildProcess, spawn } from "node:child_process";
import * as os from "node:os";
import { debugLog } from "../utils/debug.js";

const SAFE_PATH = /^[a-zA-Z0-9_\-./\\: ]+$/;

export function openInBrowser(filePath: string): void {
  if (!SAFE_PATH.test(filePath)) return;

  const platform = os.platform();

  let child: ChildProcess;
  if (platform === "win32") {
    child = spawn("cmd", ["/c", "start", "", filePath], { shell: false });
  } else if (platform === "darwin") {
    child = spawn("open", [filePath]);
  } else {
    child = spawn("xdg-open", [filePath]);
  }

  child.on("error", (err) => debugLog("browser:open", `Failed to open browser: ${err.message}`));
}

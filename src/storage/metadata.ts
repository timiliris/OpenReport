import * as fs from "fs";
import * as path from "path";
import { ReportMetadataSchema } from "../schemas/report.js";
import type { ReportMetadata } from "../types/index.js";
import { debugLog } from "../utils/debug.js";

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function validateReportId(id: string): void {
  if (!SAFE_ID_REGEX.test(id)) {
    throw new Error(`Invalid report ID: ${id}`);
  }
}

export async function saveMetadata(reportsDir: string, metadata: ReportMetadata): Promise<void> {
  validateReportId(metadata.id);
  const metaPath = path.join(reportsDir, `${metadata.id}.meta.json`);
  await fs.promises.mkdir(reportsDir, { recursive: true });
  await fs.promises.writeFile(metaPath, JSON.stringify(metadata, null, 2), "utf-8");
}

export async function loadMetadata(metaPath: string): Promise<ReportMetadata | null> {
  try {
    const content = await fs.promises.readFile(metaPath, "utf-8");
    return ReportMetadataSchema.parse(JSON.parse(content));
  } catch (e) {
    debugLog("metadata:read", e);
    return null;
  }
}

export async function listMetadata(reportsDir: string, limit?: number): Promise<ReportMetadata[]> {
  try {
    try {
      await fs.promises.access(reportsDir);
    } catch {
      return [];
    }

    const allFiles = await fs.promises.readdir(reportsDir);
    const files = allFiles.filter((f) => f.endsWith(".meta.json"));

    const results = await Promise.all(
      files.map((file) => loadMetadata(path.join(reportsDir, file))),
    );

    const metadataList = results.filter((m): m is ReportMetadata => m !== null);

    metadataList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return limit ? metadataList.slice(0, limit) : metadataList;
  } catch (e) {
    debugLog("metadata:list", e);
    return [];
  }
}

export async function deleteMetadata(reportsDir: string, id: string): Promise<boolean> {
  validateReportId(id);
  try {
    const metaPath = path.join(reportsDir, `${id}.meta.json`);
    await fs.promises.unlink(metaPath);
    return true;
  } catch (e) {
    debugLog("metadata:delete", e);
    return false;
  }
}

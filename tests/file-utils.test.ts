import { describe, test, expect, afterAll } from "bun:test";
import * as path from "path";
import * as os from "os";
import * as fs from "fs";
import { isInsidePath, getProjectName } from "../src/utils/file-utils.js";

// ── isInsidePath ────────────────────────────────────────────────────────

describe("isInsidePath", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "openreport-test-"));
  const childDir = path.join(tmpDir, "sub", "child");
  fs.mkdirSync(childDir, { recursive: true });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test("returns true when child is directly inside parent", () => {
    expect(isInsidePath(path.join(tmpDir, "sub"), tmpDir)).toBe(true);
  });

  test("returns true when child is deeply nested inside parent", () => {
    expect(isInsidePath(childDir, tmpDir)).toBe(true);
  });

  test("returns true when child equals parent (same path)", () => {
    expect(isInsidePath(tmpDir, tmpDir)).toBe(true);
  });

  test("returns false when child is outside parent", () => {
    expect(isInsidePath(os.tmpdir(), childDir)).toBe(false);
  });

  test("returns false for non-existent paths", () => {
    expect(isInsidePath("/nonexistent/path/abc123", tmpDir)).toBe(false);
  });
});

// ── getProjectName ──────────────────────────────────────────────────────

describe("getProjectName", () => {
  test("reads name from package.json when available", () => {
    // Use the actual project root which has a package.json with name "openreport"
    const projectRoot = path.resolve(import.meta.dir, "..");
    const name = getProjectName(projectRoot);
    expect(name).toBe("openreport");
  });

  test("falls back to directory name when no package.json", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "openreport-name-test-"));
    const name = getProjectName(tmpDir);
    expect(name).toBe(path.basename(tmpDir));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test("falls back to directory name when package.json has no name field", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "openreport-noname-"));
    fs.writeFileSync(path.join(tmpDir, "package.json"), JSON.stringify({ version: "1.0.0" }));
    const name = getProjectName(tmpDir);
    expect(name).toBe(path.basename(tmpDir));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});

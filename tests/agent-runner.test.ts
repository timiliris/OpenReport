import { describe, test, expect } from "bun:test";
import {
  isRetryableError,
  withRetry,
  createStreamThrottle,
  buildAnalysisPrompt,
} from "../src/pipeline/agent-runner.js";

// ── isRetryableError ────────────────────────────────────────────────────

describe("isRetryableError", () => {
  test("returns false for AbortError", () => {
    const err = new Error("aborted");
    err.name = "AbortError";
    expect(isRetryableError(err)).toBe(false);
  });

  test("returns false for 401/unauthorized errors", () => {
    expect(isRetryableError(new Error("401 Unauthorized"))).toBe(false);
    expect(isRetryableError(new Error("unauthorized access"))).toBe(false);
  });

  test("returns false for 403/forbidden errors", () => {
    expect(isRetryableError(new Error("403 Forbidden"))).toBe(false);
  });

  test("returns true for 429/rate limit errors", () => {
    expect(isRetryableError(new Error("429 Too Many Requests"))).toBe(true);
    expect(isRetryableError(new Error("rate limit exceeded"))).toBe(true);
  });

  test("returns true for 500/502/503/504 errors", () => {
    expect(isRetryableError(new Error("500 Internal Server Error"))).toBe(true);
    expect(isRetryableError(new Error("502 Bad Gateway"))).toBe(true);
    expect(isRetryableError(new Error("503 Service Unavailable"))).toBe(true);
    expect(isRetryableError(new Error("504 Gateway Timeout"))).toBe(true);
  });

  test("returns true for fetch failed errors", () => {
    expect(isRetryableError(new Error("fetch failed"))).toBe(true);
  });

  test("returns true for ECONNRESET/ECONNREFUSED errors", () => {
    expect(isRetryableError(new Error("ECONNRESET"))).toBe(true);
    expect(isRetryableError(new Error("ECONNREFUSED"))).toBe(true);
  });

  test("returns true for timeout errors", () => {
    expect(isRetryableError(new Error("request timeout"))).toBe(true);
  });

  test("returns false for generic errors", () => {
    expect(isRetryableError(new Error("something went wrong"))).toBe(false);
    expect(isRetryableError(new Error("invalid input"))).toBe(false);
  });

  test("returns false for non-Error values", () => {
    expect(isRetryableError("string error")).toBe(false);
    expect(isRetryableError(42)).toBe(false);
    expect(isRetryableError(null)).toBe(false);
    expect(isRetryableError(undefined)).toBe(false);
  });

  test("returns false for error with status 401", () => {
    const err = new Error("request failed") as Error & { status: number };
    err.status = 401;
    expect(isRetryableError(err)).toBe(false);
  });

  test("returns false for error with status 403", () => {
    const err = new Error("request failed") as Error & { status: number };
    err.status = 403;
    expect(isRetryableError(err)).toBe(false);
  });

  test("returns true for error with status 429", () => {
    const err = new Error("request failed") as Error & { status: number };
    err.status = 429;
    expect(isRetryableError(err)).toBe(true);
  });

  test("returns true for error with status >= 500", () => {
    const err = new Error("request failed") as Error & { status: number };
    err.status = 502;
    expect(isRetryableError(err)).toBe(true);
  });

  test("returns true for error with code ECONNRESET", () => {
    const err = new Error("connection reset") as Error & { code: string };
    err.code = "ECONNRESET";
    expect(isRetryableError(err)).toBe(true);
  });

  test("returns true for error with code ECONNREFUSED", () => {
    const err = new Error("connection refused") as Error & { code: string };
    err.code = "ECONNREFUSED";
    expect(isRetryableError(err)).toBe(true);
  });

  test("returns true for error with code ETIMEDOUT", () => {
    const err = new Error("timed out") as Error & { code: string };
    err.code = "ETIMEDOUT";
    expect(isRetryableError(err)).toBe(true);
  });

  test("returns false for authentication errors", () => {
    expect(isRetryableError(new Error("authentication failed"))).toBe(false);
  });
});

// ── withRetry ───────────────────────────────────────────────────────────

describe("withRetry", () => {
  test("returns result on first successful attempt", async () => {
    const result = await withRetry(() => Promise.resolve("ok"));
    expect(result).toBe("ok");
  });

  test("retries on retryable error and succeeds", async () => {
    let attempt = 0;
    const result = await withRetry(async () => {
      attempt++;
      if (attempt < 2) throw new Error("503 Service Unavailable");
      return "recovered";
    }, 2, 10);
    expect(result).toBe("recovered");
    expect(attempt).toBe(2);
  });

  test("throws after maxRetries exceeded", async () => {
    let attempt = 0;
    await expect(
      withRetry(async () => {
        attempt++;
        throw new Error("503 Service Unavailable");
      }, 2, 10)
    ).rejects.toThrow("503");
    expect(attempt).toBe(3);
  });

  test("does not retry non-retryable errors", async () => {
    let attempt = 0;
    await expect(
      withRetry(async () => {
        attempt++;
        throw new Error("401 Unauthorized");
      }, 2, 10)
    ).rejects.toThrow("401");
    expect(attempt).toBe(1);
  });

  test("applies exponential backoff", async () => {
    let attempt = 0;
    const start = Date.now();
    await expect(
      withRetry(async () => {
        attempt++;
        throw new Error("429 rate limit");
      }, 2, 50)
    ).rejects.toThrow("429");
    const elapsed = Date.now() - start;
    // baseDelay=50: delay0=50, delay1=100 => total ~150ms minimum
    expect(elapsed).toBeGreaterThanOrEqual(100);
  });
});

// ── createStreamThrottle ────────────────────────────────────────────────

describe("createStreamThrottle", () => {
  test("getFullText() returns accumulated chunks", () => {
    const throttle = createStreamThrottle(() => {}, 1000);
    throttle.push("hello ");
    throttle.push("world");
    expect(throttle.getFullText()).toBe("hello world");
  });

  test("push() calls onUpdate with last 120 chars", () => {
    const updates: string[] = [];
    const throttle = createStreamThrottle((preview) => {
      updates.push(preview);
    }, 0);
    const longText = "a".repeat(200);
    throttle.push(longText);
    expect(updates.length).toBeGreaterThanOrEqual(1);
    expect(updates[updates.length - 1].length).toBeLessThanOrEqual(120);
  });

  test("throttles updates to specified interval", () => {
    const updates: string[] = [];
    const throttle = createStreamThrottle((preview) => {
      updates.push(preview);
    }, 10_000);
    // First push triggers because lastUpdate starts at 0
    throttle.push("first");
    const countAfterFirst = updates.length;
    // Subsequent pushes within the interval should not trigger
    throttle.push("second");
    throttle.push("third");
    expect(updates.length).toBe(countAfterFirst);
    expect(throttle.getFullText()).toBe("firstsecondthird");
  });

  test("replaces newlines with spaces in preview", () => {
    const updates: string[] = [];
    const throttle = createStreamThrottle((preview) => {
      updates.push(preview);
    }, 0);
    throttle.push("line1\nline2\nline3");
    expect(updates[updates.length - 1]).not.toContain("\n");
    expect(updates[updates.length - 1]).toContain("line1 line2 line3");
  });
});

// ── buildAnalysisPrompt ─────────────────────────────────────────────────

describe("buildAnalysisPrompt", () => {
  const prompt = buildAnalysisPrompt("security-auditor", "Security Auditor", "## Project Info\n- Language: typescript");

  test("includes context info in output", () => {
    expect(prompt).toContain("## Project Info");
    expect(prompt).toContain("Language: typescript");
  });

  test("includes report tag format", () => {
    expect(prompt).toContain("<report>");
    expect(prompt).toContain("</report>");
  });

  test("includes JSON structure with severity/effort enums", () => {
    expect(prompt).toContain("critical|warning|info|suggestion");
    expect(prompt).toContain("low|medium|high");
  });

  test("includes pre-loaded source files instruction", () => {
    expect(prompt).toContain("pre-loaded source files");
  });

  test("includes finding fields", () => {
    expect(prompt).toContain('"severity"');
    expect(prompt).toContain('"effort"');
    expect(prompt).toContain('"category"');
    expect(prompt).toContain('"recommendation"');
  });
});

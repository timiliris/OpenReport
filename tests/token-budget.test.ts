import { describe, test, expect } from "bun:test";
import { estimateTokens, getModelTokenLimit } from "../src/ingestion/token-budget.js";

describe("estimateTokens", () => {
  test("'hello world' returns ceil(11/4) = 3", () => {
    expect(estimateTokens("hello world")).toBe(3);
  });

  test("empty string returns 0", () => {
    expect(estimateTokens("")).toBe(0);
  });

  test("single character returns 1", () => {
    expect(estimateTokens("a")).toBe(1);
  });

  test("four characters returns 1", () => {
    expect(estimateTokens("abcd")).toBe(1);
  });

  test("five characters returns 2", () => {
    expect(estimateTokens("abcde")).toBe(2);
  });
});

describe("getModelTokenLimit", () => {
  test("returns correct limit for known models", () => {
    expect(getModelTokenLimit("gpt-4o")).toBe(128_000);
    expect(getModelTokenLimit("claude-sonnet-4-5")).toBe(200_000);
    expect(getModelTokenLimit("gemini-2")).toBe(1_000_000);
  });

  test("uses prefix match for model variants", () => {
    // "gpt-4o-mini" should match the "gpt-4o" prefix
    expect(getModelTokenLimit("gpt-4o-mini")).toBe(128_000);
  });

  test("returns fallback (128_000) for unknown models", () => {
    expect(getModelTokenLimit("completely-unknown-model")).toBe(128_000);
  });

  test("uses config overrides when provided", () => {
    const limit = getModelTokenLimit("custom-model", { "custom-model": 50_000 });
    expect(limit).toBe(50_000);
  });

  test("config overrides take precedence over built-in limits", () => {
    const limit = getModelTokenLimit("gpt-4o", { "gpt-4o": 999_999 });
    expect(limit).toBe(999_999);
  });
});

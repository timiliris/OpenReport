const DEBUG =
  process.env.OPENREPORT_DEBUG === "1" ||
  process.env.OPENREPORT_DEBUG === "true";

const REDACT_PATTERNS = [
  /sk-[a-zA-Z0-9]{20,}/g,        // OpenAI/Anthropic keys
  /key-[a-zA-Z0-9]{20,}/g,       // Generic API keys
  /Bearer\s+[a-zA-Z0-9._-]+/gi,  // Bearer tokens
  /AIza[a-zA-Z0-9_-]{35}/g,      // Google API keys
  /(?:api[_-]?key|api[_-]?secret|token|secret[_-]?key|access[_-]?key)\s*[:=]\s*["']?[a-zA-Z0-9_-]{20,}["']?/gi, // Generic key=value patterns (covers Mistral and others)
];

function sanitize(text: string): string {
  let result = text;
  for (const pattern of REDACT_PATTERNS) {
    result = result.replace(pattern, "[REDACTED]");
  }
  return result;
}

export function debugLog(context: string, error: unknown): void {
  if (!DEBUG) return;
  const msg = error instanceof Error ? error.message : String(error);
  console.error(`[debug] ${context}: ${sanitize(msg)}`);
}

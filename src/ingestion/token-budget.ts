// Approximate token limits per model family
const MODEL_TOKEN_LIMITS: Record<string, number> = {
  // Anthropic
  "claude-sonnet-4-5": 200_000,
  "claude-opus-4": 200_000,
  "claude-haiku-4": 200_000,
  // OpenAI
  "gpt-4o": 128_000,
  "gpt-4-turbo": 128_000,
  "gpt-4": 8_192,
  "gpt-3.5": 16_000,
  "o1": 200_000,
  "o3": 200_000,
  // Google
  "gemini-2": 1_000_000,
  "gemini-1.5": 1_000_000,
  // Mistral
  "mistral-large": 128_000,
  "mistral-medium": 32_000,
  // Ollama local models
  "qwen2.5-coder": 32_000,
  "qwen2.5": 32_000,
  "llama3": 8_192,
  "llama3.1": 128_000,
  "llama3.2": 128_000,
  "codellama": 16_000,
  "deepseek-coder": 16_000,
  "mistral": 32_000,
  "mixtral": 32_000,
  "phi3": 128_000,
  "gemma2": 8_192,
};

export function getModelTokenLimit(modelId: string, configLimits?: Record<string, number>): number {
  const allLimits = { ...MODEL_TOKEN_LIMITS, ...configLimits };

  // Try exact match first
  if (allLimits[modelId]) return allLimits[modelId];

  // Try prefix match
  for (const [prefix, limit] of Object.entries(allLimits)) {
    if (modelId.startsWith(prefix)) return limit;
  }

  // Default to a conservative limit
  return 128_000;
}

// Rough token estimation (4 chars ~ 1 token for English text/code)
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

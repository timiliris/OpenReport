export interface OllamaModel {
  name: string;
  size: number;
  parameterSize: string;
}

export async function fetchOllamaModels(
  baseURL = "http://localhost:11434"
): Promise<OllamaModel[]> {
  try {
    const response = await fetch(`${baseURL}/api/tags`, {
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) return [];

    const data = (await response.json()) as {
      models?: Array<{
        name: string;
        size: number;
        details?: { parameter_size?: string };
      }>;
    };

    if (!data.models) return [];

    return data.models.map((m) => ({
      name: m.name,
      size: m.size,
      parameterSize: m.details?.parameter_size || "",
    }));
  } catch {
    return [];
  }
}

export async function isOllamaRunning(
  baseURL = "http://localhost:11434"
): Promise<boolean> {
  try {
    const response = await fetch(baseURL, {
      signal: AbortSignal.timeout(2000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

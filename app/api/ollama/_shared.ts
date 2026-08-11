export const MODEL_NAME = "fable-fusion-27b:Q4_K_M";

const OLLAMA_BASE_URL =
  process.env.OLLAMA_BASE_URL?.replace(/\/$/, "") || "http://127.0.0.1:11434";

export function modelMatches(name?: string) {
  return name?.toLowerCase() === MODEL_NAME.toLowerCase();
}

export async function ollamaFetch(
  path: string,
  init?: RequestInit,
  timeoutMs = 10_000,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(`${OLLAMA_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export function errorMessage(error: unknown) {
  if (error instanceof Error && error.name === "AbortError") {
    return "本機模型回應逾時";
  }
  if (error instanceof Error) return error.message;
  return "無法連線到本機 Ollama 服務";
}

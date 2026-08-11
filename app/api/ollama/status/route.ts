import { errorMessage, modelMatches, ollamaFetch } from "../_shared";

type OllamaModel = {
  name?: string;
  model?: string;
  size?: number;
  size_vram?: number;
  expires_at?: string;
  details?: {
    parameter_size?: string;
    quantization_level?: string;
  };
};

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [tagsResponse, runningResponse] = await Promise.all([
      ollamaFetch("/api/tags", { cache: "no-store" }),
      ollamaFetch("/api/ps", { cache: "no-store" }),
    ]);

    if (!tagsResponse.ok || !runningResponse.ok) {
      throw new Error("Ollama 狀態服務沒有回應");
    }

    const tags = (await tagsResponse.json()) as { models?: OllamaModel[] };
    const running = (await runningResponse.json()) as { models?: OllamaModel[] };
    const installedModel = tags.models?.find((model) =>
      modelMatches(model.name || model.model),
    );
    const runningModel = running.models?.find((model) =>
      modelMatches(model.name || model.model),
    );
    const model = runningModel || installedModel;

    return Response.json(
      {
        online: true,
        installed: Boolean(installedModel),
        running: Boolean(runningModel),
        model: model
          ? {
              name: model.name || model.model,
              size: model.size,
              sizeVram: runningModel?.size_vram,
              parameters: model.details?.parameter_size,
              quantization: model.details?.quantization_level,
              expiresAt: runningModel?.expires_at,
            }
          : undefined,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return Response.json(
      {
        online: false,
        installed: false,
        running: false,
        error: errorMessage(error),
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

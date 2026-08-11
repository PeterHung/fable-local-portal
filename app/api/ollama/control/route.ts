import { errorMessage, MODEL_NAME, ollamaFetch } from "../_shared";

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as { action?: "load" | "unload" };
    if (payload.action !== "load" && payload.action !== "unload") {
      return Response.json({ error: "不支援的模型操作" }, { status: 400 });
    }

    const response = await ollamaFetch(
      "/api/generate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: MODEL_NAME,
          prompt: "",
          stream: false,
          keep_alive: payload.action === "load" ? "10m" : 0,
        }),
      },
      payload.action === "load" ? 120_000 : 20_000,
    );

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || "模型操作失敗");
    }

    return Response.json({ ok: true, action: payload.action });
  } catch (error) {
    return Response.json({ error: errorMessage(error) }, { status: 503 });
  }
}

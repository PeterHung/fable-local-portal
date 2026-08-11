import { errorMessage, MODEL_NAME, ollamaFetch } from "../_shared";

type IncomingMessage = {
  role?: "user" | "assistant";
  content?: string;
};

type OutgoingMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      messages?: IncomingMessage[];
      think?: boolean;
      temperature?: number;
      systemPrompt?: string;
    };

    const messages: OutgoingMessage[] = (payload.messages || [])
      .filter(
        (message): message is Required<IncomingMessage> =>
          (message.role === "user" || message.role === "assistant") &&
          typeof message.content === "string" &&
          Boolean(message.content.trim()),
      )
      .slice(-40)
      .map((message) => ({
        role: message.role,
        content: message.content.slice(0, 40_000),
      }));

    if (!messages.length) {
      return Response.json({ error: "訊息內容不可為空" }, { status: 400 });
    }

    const systemPrompt = payload.systemPrompt?.trim().slice(0, 1_200);
    if (systemPrompt) {
      messages.unshift({ role: "system", content: systemPrompt });
    }

    const response = await ollamaFetch(
      "/api/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: MODEL_NAME,
          messages,
          stream: true,
          think: payload.think !== false,
          keep_alive: "10m",
          options: {
            num_ctx: 16_384,
            temperature: Math.min(1.5, Math.max(0, payload.temperature ?? 0.7)),
            top_p: 0.8,
            top_k: 20,
            repeat_penalty: 1.0,
          },
        }),
      },
      10 * 60_000,
    );

    if (!response.ok || !response.body) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || "本機模型無法處理這次請求");
    }

    return new Response(response.body, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return Response.json({ error: errorMessage(error) }, { status: 503 });
  }
}

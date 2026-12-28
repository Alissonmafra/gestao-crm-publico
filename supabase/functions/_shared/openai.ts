// Chamadas de IA via API da OpenAI diretamente (substitui o gateway de IA do
// Lovable, que não existe fora da plataforma deles e usava LOVABLE_API_KEY).
const API_BASE = "https://api.openai.com/v1";
export const DEFAULT_MODEL = "gpt-4o-mini";

export function resolveModel(model?: string | null): string {
  return model && model.trim() ? model.trim() : DEFAULT_MODEL;
}

function apiKey(): string {
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) throw new Error("OPENAI_API_KEY is not configured");
  return key;
}

export async function chatJson(model: string | null | undefined, messages: unknown[], jsonMode = true): Promise<string> {
  const m = resolveModel(model);
  const body: Record<string, unknown> = { model: m, messages };
  if (jsonMode) body.response_format = { type: "json_object" };
  const resp = await fetch(`${API_BASE}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey()}` },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`OpenAI error ${resp.status}: ${text.slice(0, 300)}`);
  }
  const json = await resp.json();
  return json?.choices?.[0]?.message?.content || "";
}

export async function transcribeAudio(bytes: Uint8Array, mimeType: string): Promise<string | null> {
  const formData = new FormData();
  formData.append("file", new Blob([bytes], { type: mimeType || "audio/ogg" }), "audio.ogg");
  formData.append("model", "whisper-1");
  formData.append("language", "pt");
  const resp = await fetch(`${API_BASE}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}` },
    body: formData,
  });
  if (!resp.ok) {
    console.error("Transcrição falhou", resp.status, (await resp.text()).slice(0, 300));
    return null;
  }
  return (await resp.json())?.text || null;
}

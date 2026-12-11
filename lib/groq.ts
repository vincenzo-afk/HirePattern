// Groq exposes an OpenAI-compatible API.
const BASE = "https://api.groq.com/openai/v1";
const DEFAULT_MODEL = "llama-3.3-70b-versatile";

let discovered: string | null = null;

export function groqEnabled(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}

const timeoutMs = () => Number(process.env.GROQ_TIMEOUT_MS) || 25_000;
const headers = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` });

/** Groq retires models regularly; if the configured one is gone, pick a live chat model. */
async function discoverModel(): Promise<string | null> {
  const res = await fetch(`${BASE}/models`, { headers: headers(), signal: AbortSignal.timeout(timeoutMs()) });
  if (!res.ok) return null;
  const ids: string[] = ((await res.json()).data ?? []).map((m: { id: string }) => m.id);
  const chat = ids.filter((id) => !/whisper|tts|guard|embed|vision/i.test(id));
  const prefer = [/gpt-oss-120b/, /llama.*70b/, /llama/, /gpt-oss/, /qwen/];
  for (const re of prefer) {
    const hit = chat.find((id) => re.test(id));
    if (hit) return hit;
  }
  return chat[0] ?? null;
}

async function complete(model: string, system: string, user: string): Promise<Response> {
  return fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: headers(),
    signal: AbortSignal.timeout(timeoutMs()),
    body: JSON.stringify({
      model,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
  });
}

export async function groqJSON<T>(system: string, user: string): Promise<T> {
  let model = discovered ?? process.env.GROQ_MODEL ?? DEFAULT_MODEL;
  let res = await complete(model, system, user);
  if (res.status === 404 || res.status === 400) {
    const body = await res.text();
    if (!/model/i.test(body)) throw new Error(`Groq ${res.status}: ${body.slice(0, 200)}`);
    const alt = await discoverModel();
    if (!alt || alt === model) throw new Error(`Groq ${res.status}: ${body.slice(0, 200)}`);
    console.warn(`Groq model "${model}" unavailable; using "${alt}". Set GROQ_MODEL to pin one.`);
    discovered = model = alt;
    res = await complete(model, system, user);
  }
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return JSON.parse(data.choices[0].message.content) as T;
}

/** Vision + JSON: images are data URLs. The model is configurable; default is Groq's multimodal Qwen. */
export async function groqVisionJSON<T>(system: string, user: string, images: string[]): Promise<T> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: headers(),
    signal: AbortSignal.timeout(timeoutMs()),
    body: JSON.stringify({
      model: process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b",
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: [{ type: "text", text: user }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))] },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return JSON.parse(data.choices[0].message.content) as T;
}

/** Speech to text with Whisper. */
export async function groqTranscribe(audio: Blob): Promise<string> {
  const fd = new FormData();
  fd.append("file", audio, "answer.webm");
  fd.append("model", process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo");
  fd.append("language", "en");
  fd.append("response_format", "json");
  const res = await fetch(`${BASE}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: fd,
    signal: AbortSignal.timeout(timeoutMs()),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return String((await res.json()).text ?? "").trim();
}

import { NextResponse } from "next/server";
import { err, rateLimited, tooMany } from "@/lib/http";
import { groqEnabled, groqTranscribe } from "@/lib/groq";

export const runtime = "nodejs";
const MAX_BYTES = 12 * 1024 * 1024; // ~3 minutes of opus audio is far below this

export async function POST(req: Request) {
  if (rateLimited(req)) return tooMany();
  if (!groqEnabled()) return err(503, "Speech-to-text needs a Groq key on the server. You can type your answer instead.");
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!audio || typeof audio === "string") return err(400, "No audio uploaded");
  if (audio.size === 0) return err(400, "The recording was empty");
  if (audio.size > MAX_BYTES) return err(413, "Recording too long");
  if (!/^audio\/|^video\/webm/.test(audio.type || "audio/webm")) return err(415, "Unsupported audio format");
  try {
    const text = await groqTranscribe(audio);
    return NextResponse.json({ text });
  } catch (e) {
    console.error("Transcription failed:", e);
    return err(502, "Couldn't transcribe that answer. Try again, or type it.");
  }
}

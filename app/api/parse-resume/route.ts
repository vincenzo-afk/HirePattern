import { NextResponse } from "next/server";
import { pdfToText } from "@/lib/pdf";
import { err, MAX_RESUME_CHARS, rateLimited, tooMany } from "@/lib/http";

export const runtime = "nodejs";
const MAX_BYTES = 5 * 1024 * 1024;

export async function POST(req: Request) {
  if (rateLimited(req)) return tooMany();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return err(400, "No file uploaded");
  if (file.size > MAX_BYTES) return err(413, "File too large (max 5 MB)");
  const name = file.name.toLowerCase();
  const isPdf = name.endsWith(".pdf");
  if (!isPdf && !name.endsWith(".txt")) return err(415, "Upload a PDF or .txt file");
  const buf = Buffer.from(await file.arrayBuffer());
  try {
    const text = (isPdf ? await pdfToText(buf) : buf.toString("utf8")).replace(/\u0000/g, "").trim();
    if (!text) return err(422, isPdf ? "No text found in this PDF (is it a scanned image?)" : "The file is empty");
    return NextResponse.json({ text: text.slice(0, MAX_RESUME_CHARS) });
  } catch (e) {
    console.error("PDF parse failed:", e);
    return err(422, "Could not read this PDF");
  }
}

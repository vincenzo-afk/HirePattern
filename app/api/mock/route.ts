import { NextResponse } from "next/server";
import { getCompany } from "@/lib/companies";
import { freshQuestions } from "@/lib/analyze";
import { pickQuestions } from "@/lib/questions";
import { err, jsonObject, rateLimited, tooMany } from "@/lib/http";
import type { MockQuestion } from "@/lib/types";

export async function POST(req: Request) {
  if (rateLimited(req)) return tooMany();
  const body = await jsonObject(req);
  if (!body) return err(400, "Request body must be a JSON object");
  const company = typeof body.company === "string" ? getCompany(body.company) : undefined;
  if (!company) return err(400, "Unknown company");
  if (body.topic != null && typeof body.topic !== "string") return err(400, "Topic must be text");
  if (body.exclude != null && (!Array.isArray(body.exclude) || body.exclude.some((x) => typeof x !== "string"))) return err(400, "exclude must be a list of ids");
  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 100) : "";
  const count = Math.min(10, Math.max(1, Math.floor(Number(body.count)) || 5));
  const exclude = ((body.exclude as string[] | undefined) ?? []).slice(0, 500);
  if (body.kind != null && !["technical", "hr", "any"].includes(body.kind as string)) return err(400, "kind must be technical, hr or any");
  const kind = (body.kind as "technical" | "hr" | "any" | undefined) ?? "any";

  // Brand-new AI questions on request (falls back to the bank if AI is unavailable).
  if (body.fresh === true) {
    const ai = await freshQuestions(company, topic || undefined, count);
    if (ai.length) return NextResponse.json({ questions: ai, source: "ai" });
  }

  const { questions, recycled, total } = pickQuestions(company.slug, { count, exclude, kind, topic: topic || undefined });
  const out: MockQuestion[] = questions.map((q) => ({ ...q, source: "bank" }));
  return NextResponse.json({ questions: out, source: "bank", recycled, total });
}

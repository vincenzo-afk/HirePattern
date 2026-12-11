import { NextResponse } from "next/server";
import { getCompany } from "@/lib/companies";
import { analyze } from "@/lib/analyze";
import { MAX_DAYS, MIN_DAYS } from "@/lib/engine";
import { err, jsonObject, MAX_RESUME_CHARS, rateLimited, tooMany } from "@/lib/http";

export async function POST(req: Request) {
  if (rateLimited(req)) return tooMany();
  const body = await jsonObject(req);
  if (!body) return err(400, "Request body must be a JSON object");
  const company = typeof body.company === "string" ? getCompany(body.company) : undefined;
  if (!company) return err(400, "Unknown company");
  if (typeof body.resume !== "string") return err(400, "Resume text is required");
  const resume = body.resume.trim();
  if (resume.length > MAX_RESUME_CHARS) return err(413, `Resume is too long (max ${MAX_RESUME_CHARS.toLocaleString()} characters)`);
  if (resume.length < 30) return err(400, "Resume text is too short (min 30 characters)");
  if (body.days != null && (typeof body.days !== "number" || !Number.isInteger(body.days) || body.days < MIN_DAYS || body.days > MAX_DAYS))
    return err(400, `days must be a whole number from ${MIN_DAYS} to ${MAX_DAYS}`);
  return NextResponse.json(await analyze(resume, company, body.days as number | undefined));
}

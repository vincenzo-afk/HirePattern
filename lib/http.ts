import { NextResponse } from "next/server";

export const MAX_RESUME_CHARS = 50_000;

export const err = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Parse a JSON object body; null for anything else (invalid JSON, arrays, primitives). */
export async function jsonObject(req: Request): Promise<Record<string, unknown> | null> {
  const body = await req.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
}

// Fixed-window in-memory limiter. Per server instance: enough to stop casual abuse of the AI quota.
const hits = new Map<string, { n: number; reset: number }>();

/**
 * Client IP that the client cannot choose. x-real-ip is set by the hosting proxy (Vercel, nginx);
 * otherwise use the LAST x-forwarded-for entry (appended by our proxy). The first entry is
 * client-controlled, so keying on it would let anyone bypass the limit by spoofing the header.
 */
export function clientIp(req: Request): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const xff = req.headers.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return xff?.length ? xff[xff.length - 1] : "local";
}

export function rateLimited(req: Request, limit = Number(process.env.RATE_LIMIT_PER_MIN) || 20): boolean {
  const ip = clientIp(req);
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k); // evict expired only
    hits.set(ip, { n: 1, reset: now + 60_000 });
    return false;
  }
  return ++h.n > limit;
}
export const tooMany = () => err(429, "Too many requests. Please wait a minute and try again.");

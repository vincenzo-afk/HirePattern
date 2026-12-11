"use client";
import { supabase } from "./supabase";
import { analyzedCompanies, clearPlans, DEMO_KEY, loadAnalysis, loadDone, writePlan } from "./store";
import type { AnalysisResult } from "./types";

async function userId(): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.user.id ?? null;
}

const OWNER = "hp:owner";

/**
 * Two-way sync on load: cloud plans overwrite local copies; local-only plans
 * (made while signed out) are uploaded. Local data that belongs to a DIFFERENT
 * account (e.g. a shared PC where the last session expired) is wiped, never uploaded.
 * Returns false when not signed in or on error.
 */
export async function syncPlans(): Promise<boolean> {
  const sb = supabase();
  const uid = await userId();
  if (!sb || !uid) return false;
  const owner = localStorage.getItem(OWNER);
  if (owner && owner !== uid) clearPlans();
  localStorage.setItem(OWNER, uid);
  const { data, error } = await sb.from("study_plans").select("company_slug, analysis, done").order("updated_at", { ascending: false });
  if (error) { console.warn("Supabase sync failed:", error.message); return false; }
  const remote = new Set<string>();
  for (const row of data ?? []) { remote.add(row.company_slug); writePlan(row.company_slug, row.analysis, row.done); }
  // On a device with no history, open the plan the user touched most recently.
  if (data?.length && !localStorage.getItem("hp:last")) localStorage.setItem("hp:last", data[0].company_slug);
  const missing = analyzedCompanies().filter((k) => !remote.has(k));
  for (const k of missing) await pushPlan(k, loadAnalysis(k)!, loadDone(k));
  return true;
}

export async function pushPlan(key: string, analysis: AnalysisResult, done: Record<number, boolean> = {}) {
  const sb = supabase();
  if (!sb || key === DEMO_KEY || !(await userId())) return;
  const { error } = await sb.from("study_plans").upsert(
    { company_slug: key, analysis, done, updated_at: new Date().toISOString() },
    { onConflict: "user_id,company_slug" },
  );
  if (error) console.warn("Supabase save failed:", error.message);
}

// Progress saves are serialized per plan and coalesced: while one save is in flight, only the
// newest state is kept, so rapid clicks can never land in the cloud out of order.
const pending = new Map<string, Record<number, boolean>>();
const inflight = new Set<string>();

export function pushDone(key: string, done: Record<number, boolean>): Promise<void> {
  if (key === DEMO_KEY || !supabase()) return Promise.resolve();
  pending.set(key, done);
  return inflight.has(key) ? Promise.resolve() : drain(key);
}

async function drain(key: string) {
  inflight.add(key);
  try {
    while (pending.has(key)) {
      const done = pending.get(key)!;
      pending.delete(key);
      const sb = supabase()!;
      const uid = await userId();
      if (!uid) break;
      const { error } = await sb.from("study_plans").update({ done, updated_at: new Date().toISOString() }).eq("user_id", uid).eq("company_slug", key);
      if (error) console.warn("Supabase save failed:", error.message);
    }
  } finally {
    inflight.delete(key);
  }
}

/** Resolves once every queued progress save has been sent (used in tests and before sign-out). */
export async function flushDone() {
  while (inflight.size) await new Promise((r) => setTimeout(r, 50));
}

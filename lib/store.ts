"use client";
import type { AnalysisResult } from "./types";
// Browser persistence (zero setup). See supabase/schema.sql for the hosted equivalent.
// The demo lives under its own key so it never overwrites a real analysis.
export const DEMO_KEY = "demo";
const A = (key: string) => `hp:analysis:${key}`;
const D = (key: string) => `hp:done:${key}`;

function valid(a: unknown): a is AnalysisResult {
  if (!a || typeof a !== "object") return false;
  const r = a as AnalysisResult;
  return typeof r.company === "string" && typeof r.match_score === "number" && Array.isArray(r.plan) && r.plan.length > 0 &&
    r.plan.every((d) => typeof d?.day === "number" && typeof d.focus === "string" && Array.isArray(d.tasks)) &&
    Array.isArray(r.skill_scores) && Array.isArray(r.missing_skills) && Array.isArray(r.strengths);
}

function read(key: string): unknown {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export function saveAnalysis(a: AnalysisResult, key = a.company) {
  localStorage.setItem(A(key), JSON.stringify(a));
  localStorage.removeItem(D(key)); // a fresh plan starts with fresh progress
  if (key !== DEMO_KEY) localStorage.setItem("hp:last", key);
}

/** The last resume analyzed in this browser, so switching company on the dashboard can re-run instantly. */
export const saveResume = (text: string) => { try { localStorage.setItem("hp:resume", text.slice(0, 50000)); } catch { /* quota */ } };
export const loadResume = () => (typeof localStorage === "undefined" ? "" : localStorage.getItem("hp:resume") ?? "");

export function loadAnalysis(key?: string | null): AnalysisResult | null {
  const k = key || localStorage.getItem("hp:last");
  if (!k) return null;
  const a = read(A(k));
  return valid(a) ? a : null;
}

export function analyzedCompanies(): string[] {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith("hp:analysis:") && k !== A(DEMO_KEY) && valid(read(k))) out.push(k.slice("hp:analysis:".length));
  }
  return out.sort();
}

/** Write a plan exactly as given (used when pulling from the cloud; keeps its progress). */
export function writePlan(key: string, a: unknown, done: unknown) {
  if (!valid(a)) return;
  localStorage.setItem(A(key), JSON.stringify(a));
  localStorage.setItem(D(key), JSON.stringify(done && typeof done === "object" ? done : {}));
}

/** Remove every saved plan except the demo (on sign-out, so the next user starts clean). */
export function clearPlans() {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith("hp:") && !k.endsWith(`:${DEMO_KEY}`)) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
}

export function loadDone(key: string): Record<number, boolean> {
  const d = read(D(key));
  return d && typeof d === "object" && !Array.isArray(d) ? (d as Record<number, boolean>) : {};
}
export function saveDone(key: string, d: Record<number, boolean>) {
  localStorage.setItem(D(key), JSON.stringify(d));
}

/** Wipes everything HirePattern keeps in this browser: plans, progress, interview reports and seen-question lists. */
export function clearAllLocal() {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith("hp:")) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
  return keys.length;
}

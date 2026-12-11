"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { syncPlans } from "@/lib/sync";
import DotField from "@/components/DotField";

type Mode = "in" | "up";

/** 0-4: length, mixed case, digits, symbols. Only shown while creating an account. */
function strength(p: string) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return Math.min(4, s);
}
const STRENGTH = ["Too short", "Weak", "Fair", "Good", "Strong"];
const STRENGTH_COLOR = ["bg-danger", "bg-danger", "bg-gap", "bg-signal", "bg-signal-hover"];

export default function LoginPage() {
  const sb = supabase();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [shake, setShake] = useState(0);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => { emailRef.current?.focus(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!sb) return;
    setBusy(true); setError(""); setInfo("");
    const fail = (m: string) => { setError(m); setShake((n) => n + 1); };
    try {
      if (mode === "up") {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/dashboard` } });
        if (error) return fail(error.message);
        if (!data.session) return setInfo("Check your inbox to confirm your email, then sign in.");
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return fail(error.message === "Invalid login credentials" ? "Wrong email or password." : error.message);
      }
      await syncPlans();
      window.location.href = "/dashboard";
    } catch {
      fail("Network error. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const switchMode = (m: Mode) => { setMode(m); setError(""); setInfo(""); };
  const st = strength(password);

  return (
    <div className="grid overflow-hidden rounded-2xl border border-line bg-ink-2 lg:min-h-[620px] lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-ink p-10 lg:flex">
        <DotField className="absolute inset-0 h-full w-full opacity-80" />
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-signal/20 blur-3xl" aria-hidden="true" />
        <div className="relative space-y-4">
          <p className="label text-iris">Your prep, everywhere</p>
          <h2 className="max-w-sm text-3xl font-semibold leading-tight tracking-tight">Pick up exactly where you left off.</h2>
        </div>

        <div className="relative space-y-5">
          <PreviewCard />
          <ul className="space-y-3 text-sm text-paper-dim">
            {[
              ["sync", "Plans and ticked-off days sync across your laptop and phone"],
              ["lock", "Only you can read your plans: row-level security on every row"],
              ["spark", "Nothing is locked: every feature also works without an account"],
            ].map(([icon, text], i) => (
              <li key={icon} className="fade-in flex items-center gap-3" style={{ "--d": `${300 + i * 120}ms` } as React.CSSProperties}>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-line-strong bg-ink-3 text-iris"><Icon name={icon} /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm space-y-7">
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">{mode === "in" ? "Welcome back" : "Create your account"}</h1>
            <p className="text-sm text-paper-faint">{mode === "in" ? "Sign in to sync your plans across devices." : "Free. Takes ten seconds. No spam, ever."}</p>
          </div>

          {/* Segmented control with a sliding indicator */}
          <div role="tablist" aria-label="Account mode" className="relative grid grid-cols-2 rounded-lg border border-line-strong bg-ink p-1">
            <span aria-hidden="true" className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-md bg-ink-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition-transform duration-300 ease-[cubic-bezier(.2,.8,.2,1)] ${mode === "up" ? "translate-x-full" : ""}`} />
            {(["in", "up"] as Mode[]).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => switchMode(m)}
                className={`relative z-10 rounded-md py-2 text-sm font-medium transition-colors ${mode === m ? "text-paper" : "text-paper-faint hover:text-paper-dim"}`}>
                {m === "in" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          {!sb ? (
            <p className="rounded-lg border border-line bg-ink px-4 py-3 text-sm text-paper-dim">
              Accounts aren&apos;t configured on this server. Everything still works: your progress is saved in this browser.
            </p>
          ) : (
            <form key={shake} onSubmit={submit} className={`space-y-4 ${shake ? "shake" : ""}`} noValidate={false}>
              <Field label="Email" icon="mail">
                <input ref={emailRef} id="email" className="input pl-10" type="email" required autoComplete="email" placeholder="you@college.edu"
                  value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label="Password" icon="key">
                <input id="password" className="input pl-10 pr-11" type={show ? "text" : "password"} required minLength={6}
                  autoComplete={mode === "in" ? "current-password" : "new-password"} placeholder={mode === "up" ? "At least 8 characters" : "Your password"}
                  value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide characters" : "Show characters"} aria-pressed={show}
                  className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-paper-faint transition hover:bg-ink-4 hover:text-paper">
                  <Icon name={show ? "eye-off" : "eye"} />
                </button>
              </Field>

              {mode === "up" && password && (
                <div className="fade-in space-y-1.5" aria-live="polite">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[0, 1, 2, 3].map((i) => (
                      <span key={i} className={`h-1 rounded-full transition-colors duration-300 ${i < Math.max(1, st) ? STRENGTH_COLOR[st] : "bg-ink-4"}`} />
                    ))}
                  </div>
                  <p className="text-xs text-paper-faint">Password strength: <span className="text-paper-dim">{STRENGTH[st]}</span></p>
                </div>
              )}

              {error && <p role="alert" data-testid="error" className="fade-in rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{error}</p>}
              {info && <p role="status" className="fade-in rounded-lg border border-signal/30 bg-signal/10 px-3.5 py-2.5 text-sm text-iris">{info}</p>}

              <button className="btn group w-full py-3" disabled={busy}>
                {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />}
                {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
                {!busy && <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>}
              </button>
            </form>
          )}

          <div className="flex items-center gap-3 text-xs text-paper-faint">
            <span className="h-px flex-1 bg-line-strong" /> or <span className="h-px flex-1 bg-line-strong" />
          </div>
          <Link href="/dashboard?demo=1" className="btn-ghost w-full py-3">Continue without an account</Link>
        </div>
      </div>
    </div>
  );
}

function Field({ label, icon, children }: { label: string; icon: string; children: React.ReactNode }) {
  const id = label.toLowerCase();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-paper-dim">{label}</label>
      <div className="group relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-paper-faint transition group-focus-within:text-iris"><Icon name={icon} /></span>
        {children}
      </div>
    </div>
  );
}

/** A live miniature of the dashboard: the plan fills in, so the panel shows what an account keeps. */
function PreviewCard() {
  const [n, setN] = useState(3);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setN((v) => (v >= 9 ? 3 : v + 1)), 1400);
    return () => clearInterval(t);
  }, []);
  const days = ["C & Pointers", "C & Pointers", "Low-Level Design", "Puzzles", "Problem Solving"];
  return (
    <div className="rounded-xl border border-line-strong bg-ink-2/90 p-4 shadow-2xl shadow-black/50 backdrop-blur">
      <div className="mb-3 flex items-center justify-between text-xs">
        <span className="font-medium text-paper">Zoho · 9-day plan</span>
        <span className="font-mono tabular-nums text-paper-faint">{n}/9 done</span>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-ink-4">
        <div className="h-full rounded-full bg-gradient-to-r from-signal to-signal-hover transition-[width] duration-700 ease-out" style={{ width: `${(n / 9) * 100}%` }} />
      </div>
      <ul className="space-y-2">
        {days.map((d, i) => {
          const done = i < Math.min(n, days.length);
          return (
            <li key={i} className="flex items-center gap-2.5 text-xs">
              <span className={`grid h-4 w-4 place-items-center rounded border transition-colors duration-500 ${done ? "border-signal bg-signal text-white" : "border-line-strong"}`}>
                {done && <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M3.5 8.5l3 3 6-7" /></svg>}
              </span>
              <span className={`transition-colors duration-500 ${done ? "text-paper-faint line-through decoration-paper-faint/50" : "text-paper-dim"}`}>Day {i + 1} · {d}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const PATHS: Record<string, React.ReactNode> = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3M15 8l2 2" /></>,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  "eye-off": <><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
  sync: <><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4" /></>,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  spark: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6" /></>,
};
function Icon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}

"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import SkillRadar from "@/components/SkillRadar";
import CountUp from "@/components/CountUp";
import Reveal from "@/components/Reveal";
import { getCompany } from "@/lib/companies";
import { analyzeLocal } from "@/lib/engine";
import { DEMO_DAYS, DEMO_RESUME } from "@/lib/demo";
import { analyzedCompanies, DEMO_KEY, loadAnalysis, loadDone, loadResume, saveAnalysis, saveDone } from "@/lib/store";
import { companies } from "@/lib/companies";
import { postJSON } from "@/lib/client";
import { pushPlan } from "@/lib/sync";
import { pushDone, syncPlans } from "@/lib/sync";
import type { AnalysisResult, PlanDay } from "@/lib/types";

const isSafeLink = (u?: string) => /^https:\/\//.test(u ?? "");

export default function Dashboard() {
  const [a, setA] = useState<AnalysisResult | null>(null);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const doneRef = useRef<Record<number, boolean>>({});
  const [state, setState] = useState<"loading" | "empty" | "ready">("loading");
  const [key, setKey] = useState("");
  const [others, setOthers] = useState<string[]>([]);
  const [switching, setSwitching] = useState("");
  const [justDone, setJustDone] = useState<number | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const demo = p.has("demo");
    (async () => {
      if (!demo) await syncPlans();
      // Fresh devices have no "last" key yet: fall back to any saved (or just-synced) plan.
      const k = demo ? DEMO_KEY : p.get("company") || localStorage.getItem("hp:last") || analyzedCompanies()[0] || "";
      let res = k ? loadAnalysis(k) : null;
      if (demo) {
        // Computed locally: instant, identical for every visitor, and works with no network or AI key.
        res = { ...analyzeLocal(DEMO_RESUME, getCompany("zoho")!, DEMO_DAYS), generated_at: "2026-01-01T00:00:00.000Z" };
        saveAnalysis(res, DEMO_KEY);
      }
      setOthers(analyzedCompanies());
      if (res && getCompany(res.company)) {
        if (!demo) localStorage.setItem("hp:last", k); // the Dashboard link reopens the company you last viewed
        setA(res); setKey(k); const d = loadDone(k); doneRef.current = d; setDone(d); setState("ready"); } else setState("empty");
    })();
  }, []);

  if (state === "loading") return (
    <div className="space-y-4" aria-busy="true">
      <div className="h-10 w-72 animate-pulse rounded-xl bg-ink-3" />
      <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="card h-32 animate-pulse" />)}</div>
      <p className="sr-only">Loading…</p>
    </div>
  );
  if (state === "empty" || !a) return (
    <div className="card mx-auto max-w-md space-y-5 py-10 text-center">
      <p className="label">Dashboard</p>
      <p className="text-xl font-semibold">No analysis yet.</p>
      <p className="text-sm text-paper-dim">Analyze your resume against a company, or explore a sample first.</p>
      <div className="flex justify-center gap-2"><Link className="btn" href="/analyze">Analyze resume</Link><a className="btn-ghost" href="/dashboard?demo=1">Load demo</a></div>
    </div>
  );

  const c = getCompany(a.company)!;
  const completed = a.plan.filter((d) => done[d.day]).length;
  const pct = Math.round((completed / a.plan.length) * 100);
  const next = a.plan.find((d) => !done[d.day]);
  // The ref always holds the latest map, so rapid double-clicks never build on stale state.
  const toggle = (day: number) => {
    const n = { ...doneRef.current, [day]: !doneRef.current[day] };
    doneRef.current = n;
    setDone(n);
    saveDone(key, n);
    pushDone(key, n);
    setJustDone(n[day] ? day : null);
  };
  const isDemo = key === DEMO_KEY;

  // Already analyzed: open it. Otherwise re-run on the last resume (same deadline), or send to the analyzer.
  async function switchTo(slug: string) {
    if (!slug || slug === key) return;
    if (others.includes(slug)) { window.location.href = `/dashboard?company=${slug}`; return; }
    const resume = loadResume();
    if (!resume) { window.location.href = `/analyze?company=${slug}`; return; }
    setSwitching(slug);
    const { data } = await postJSON<AnalysisResult>("/api/analyze", { company: slug, resume, days: isDemo ? undefined : a?.days });
    if (!data) { window.location.href = `/analyze?company=${slug}`; return; }
    saveAnalysis(data);
    await pushPlan(slug, data);
    window.location.href = `/dashboard?company=${slug}`;
  }
  const weeks: PlanDay[][] = [];
  a.plan.forEach((d, i) => { (weeks[Math.floor(i / 7)] ??= []).push(d); });

  return (
    <div className="space-y-8">
      {isDemo && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border border-gap/30 bg-gap/10 px-4 py-2.5 text-sm text-gap">
          Demo: a web developer with 9 days until a Zoho drive.
          <Link href="/analyze" className="font-medium underline underline-offset-2">Analyze yours</Link>
        </p>
      )}

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="label">{c.role}</p>
          <h1 className="text-4xl font-semibold tracking-tight">Your {c.name} prep</h1>
          <p className="font-mono text-xs text-paper-faint">
            {key === DEMO_KEY ? "sample analysis" : `generated ${new Date(a.generated_at).toLocaleString()}`} · {a.days ?? a.plan.length} days to the drive · engine: {a.engine === "groq" ? "Groq AI" : "local pattern engine"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Switch company" className="input w-auto" value={switching || (isDemo ? "" : key)} disabled={!!switching}
            onChange={(e) => switchTo(e.target.value)}>
            {isDemo && <option value="">Demo (Zoho)</option>}
            {others.length > 0 && (
              <optgroup label="Your plans">
                {others.map((s) => <option key={s} value={s}>{getCompany(s)?.name ?? s}</option>)}
              </optgroup>
            )}
            <optgroup label={others.length ? "Analyze for another company" : "Analyze for a company"}>
              {companies.filter((x) => !others.includes(x.slug)).map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
            </optgroup>
          </select>
          {switching && <span className="self-center text-sm text-paper-faint" role="status">Analyzing for {getCompany(switching)?.name}…</span>}
          <Link href={`/mock?company=${c.slug}`} className="btn-ghost">Practice {c.name} questions</Link>
        </div>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card glow space-y-2">
          <p className="label">Pattern match</p>
          <p className="stat text-iris"><CountUp value={a.match_score} suffix="%" testId="match-score" /></p>
          <p className="text-xs text-paper-faint">How closely your resume covers {c.name}&apos;s weighted skills.</p>
        </div>
        <div className="card glow space-y-2">
          <p className="label">Gaps found</p>
          <p className="stat text-gap"><CountUp value={a.missing_skills.length} ms={700} /></p>
          <p className="text-xs text-paper-faint">Skills {c.name} tests that your resume doesn&apos;t show.</p>
        </div>
        <div className="card glow space-y-3">
          <p className="label">Plan progress</p>
          <p className="stat">{completed}/{a.plan.length}</p>
          <div className="h-1.5 rounded-full bg-ink-3">
            <div role="progressbar" aria-label="Plan progress" aria-valuenow={completed} aria-valuemin={0} aria-valuemax={a.plan.length}
              className="h-1.5 rounded-full bg-signal shadow-[0_0_12px_rgba(94,106,210,.55)] transition-all duration-700 ease-out" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {next && (
        <Reveal className="card flex flex-wrap items-center justify-between gap-4 border-signal/30 bg-gradient-to-r from-signal/[0.06] to-transparent">
          <div className="space-y-1">
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-label text-iris"><span className="pulse-dot h-1.5 w-1.5 rounded-full bg-signal" />Up next · day {next.day}</p>
            <p className="text-lg font-medium">{next.focus}</p>
            <p className="text-sm text-paper-dim">{next.tasks[0]?.title}</p>
          </div>
          <a href={`#day-${next.day}`} className="btn-ghost">Jump to day {next.day}</a>
        </Reveal>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Reveal as="section" className="card">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">You vs {c.name}</h2>
            <span className="label">skill coverage</span>
          </div>
          <SkillRadar data={a.skill_scores} />
        </Reveal>
        <Reveal as="section" delay={120} className="card space-y-6">
          <div>
            <h2 className="mb-3 font-semibold text-gap">What you are missing</h2>
            {a.missing_skills.length === 0 ? <p className="text-sm text-paper-dim">No major gaps. Focus on timed practice.</p> : (
              <ul className="space-y-3">
                {a.missing_skills.map((m) => (
                  <li key={m.skill} className="border-l-2 border-gap/60 pl-3 text-sm">
                    <span className="font-medium">{m.skill}:</span> <span className="text-paper-dim">{m.reason}</span>
                  </li>
                ))}
              </ul>
            )}
            {a.skipped && a.skipped.length > 0 && (
              <div className="mt-4 rounded-xl border border-line bg-ink px-4 py-3 text-sm" data-testid="skipped">
                <p className="font-medium">Skipping on purpose: {a.skipped.join(", ")}</p>
                <p className="mt-1 text-paper-dim">With {a.days} days left, these count for the fewest marks at {c.name}. Your days go to the gaps that matter most; come back to these only if you finish early.</p>
              </div>
            )}
          </div>
          <div>
            <h2 className="mb-3 font-semibold text-iris">Strengths</h2>
            {a.strengths.length === 0 ? <p className="text-sm text-paper-dim">Nothing on your resume matches this pattern yet. The sprint starts from the fundamentals.</p> : (
              <ul className="space-y-2">
                {a.strengths.map((s) => <li key={s} className="border-l-2 border-signal/60 pl-3 text-sm text-paper-dim">{s}</li>)}
              </ul>
            )}
          </div>
        </Reveal>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-semibold tracking-tight">{a.plan.length}-day plan</h2>
          <span className="font-mono text-xs text-paper-faint">{pct}% complete</span>
        </div>
        {weeks.map((week, w) => {
          const wDone = week.filter((d) => done[d.day]).length;
          return (
            <Reveal key={w} className="card space-y-3">
              <div className="flex items-baseline justify-between">
                <h3 className="label">Week {w + 1}</h3>
                <span className="font-mono text-[11px] text-paper-faint">{wDone}/{week.length}</span>
              </div>
              <ol className="divide-y divide-line">
                {week.map((d) => (
                  <li key={d.day} id={`day-${d.day}`} className="-mx-2 flex scroll-mt-24 gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-ink-3/60 target:bg-signal/[0.06]">
                    <input type="checkbox" aria-label={`Mark day ${d.day} complete`} checked={!!done[d.day]} onChange={() => toggle(d.day)}
                      className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-[#5E6AD2]" />
                    <div className={`min-w-0 flex-1 transition ${done[d.day] ? "opacity-45" : ""}`}>
                      <p className="text-sm">
                        <span className={`mr-2 inline-block font-mono text-xs text-iris ${justDone === d.day ? "pop" : ""}`}>D{String(d.day).padStart(2, "0")}</span>
                        <span className={`break-words font-medium ${done[d.day] ? "line-through decoration-paper-faint" : ""}`}>{d.focus}</span>
                      </p>
                      <ul className="mt-1 space-y-0.5 break-words text-sm text-paper-dim">
                        {d.tasks.map((t, i) => (
                          <li key={i}>
                            {isSafeLink(t.resource)
                              ? <a href={t.resource} target="_blank" rel="noreferrer" className="hover:text-iris hover:underline">{t.title} ↗</a>
                              : t.title}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </li>
                ))}
              </ol>
            </Reveal>
          );
        })}
      </section>
    </div>
  );
}

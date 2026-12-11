"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { companies } from "@/lib/companies";
import { DEMO_RESUME } from "@/lib/demo";
import { saveAnalysis, saveResume } from "@/lib/store";
import { callApi, postJSON } from "@/lib/client";
import { pushPlan } from "@/lib/sync";
import type { AnalysisResult } from "@/lib/types";

const MAX = 50000;

export default function AnalyzePage() {
  const router = useRouter();
  const [company, setCompany] = useState(companies[0].slug);
  const [resume, setResume] = useState("");
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState<"" | "upload" | "analyze">("");
  const [error, setError] = useState("");
  const [days, setDays] = useState(30);

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("company");
    if (c && companies.some((x) => x.slug === c)) setCompany(c);
  }, []);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setBusy("upload"); setError("");
    const fd = new FormData(); fd.append("file", f);
    const { data, error } = await callApi<{ text: string }>("/api/parse-resume", { method: "POST", body: fd });
    setBusy("");
    if (error || !data) return setError(error ?? "Upload failed");
    setFileName(f.name);
    setResume(data.text);
  }

  async function run() {
    setBusy("analyze"); setError("");
    const { data, error } = await postJSON<AnalysisResult>("/api/analyze", { company, resume, days });
    // Stay busy until we've navigated away, so the button can't be double-submitted.
    if (error || !data) { setBusy(""); return setError(error ?? "Analysis failed"); }
    saveAnalysis(data);
    saveResume(resume);
    await pushPlan(company, data);
    router.push(`/dashboard?company=${company}`);
  }

  const selected = companies.find((c) => c.slug === company)!;
  const ready = resume.trim().length >= 30;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-6">
        <header className="space-y-2">
          <h1 className="text-4xl font-semibold tracking-tight">Measure your resume against one company.</h1>
        </header>

        <div className="card space-y-6">
          <div className="space-y-2">
            <label htmlFor="company" className="label block">1 · Target company</label>
            <select id="company" aria-label="Target company" className="input" value={company} onChange={(e) => setCompany(e.target.value)}>
              {companies.map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.role})</option>)}
            </select>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <label htmlFor="days" className="label block">2 · Days until the drive</label>
              <span className="font-mono text-sm text-iris" aria-hidden="true">{days} days</span>
            </div>
            <input id="days" type="range" min={5} max={30} step={1} value={days} onChange={(e) => setDays(Number(e.target.value))}
              aria-label="Days until the drive" aria-valuetext={`${days} days`} className="w-full accent-[#5E6AD2]" />
            <div className="flex flex-wrap gap-2">
              {[7, 14, 30].map((d) => (
                <button key={d} type="button" onClick={() => setDays(d)} aria-pressed={days === d}
                  className={`chip transition hover:border-paper-faint ${days === d ? "border-signal text-iris" : ""}`}>
                  {d === 7 ? "Next week" : d === 14 ? "Two weeks" : "A month"}
                </button>
              ))}
            </div>
            {days < 14 && <p className="text-xs leading-relaxed text-gap">Short on time: the plan will drop the gaps that cost the fewest marks, so every day goes where it counts.</p>}
          </div>

          <div className="space-y-2">
            <span className="label block">3 · Your resume</span>
            <label className={`flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center transition
              ${busy ? "cursor-wait opacity-60" : "cursor-pointer hover:border-signal hover:bg-ink-3"}`}>
              <input aria-label="Upload resume" type="file" disabled={!!busy} accept=".pdf,.txt" className="sr-only"
                onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
              <span className="text-sm font-medium">{busy === "upload" ? "Reading your resume…" : fileName ? `Loaded ${fileName}` : "Upload PDF or .txt"}</span>
              <span className="text-xs text-paper-faint">{fileName ? "Choose another file to replace it" : "Max 5 MB. Text-based PDFs only (not scans)."}</span>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <label htmlFor="resume-text" className="text-sm text-paper-dim">or paste it</label>
              <button type="button" className="text-sm text-iris hover:underline" onClick={() => { setResume(DEMO_RESUME); setFileName(""); }}>Use demo resume</button>
            </div>
            <textarea id="resume-text" maxLength={MAX} aria-label="Resume text" className="input h-56 resize-y font-mono text-xs leading-relaxed"
              value={resume} onChange={(e) => setResume(e.target.value)} placeholder="Skills, projects, internships, achievements…" />
            <p className="text-right font-mono text-[11px] text-paper-faint">{resume.length.toLocaleString()} / {MAX.toLocaleString()}</p>
          </div>

          {error && <p role="alert" data-testid="error" className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{error}</p>}

          <button className="btn w-full py-3" disabled={!!busy || !ready} onClick={run}>
            {busy === "analyze" ? "Analyzing…" : `Find my gaps and build my ${days}-day plan`}
          </button>
          {!ready && !busy && <p className="-mt-3 text-center text-xs text-paper-faint">Add at least 30 characters of resume text to continue.</p>}
        </div>
      </div>

      <aside className="space-y-4 lg:pt-[5.5rem]">
        <div key={selected.slug} className="card glow fade-in space-y-4">
          <p className="label">{selected.name} looks for</p>
          <ul className="space-y-2.5">
            {[...selected.skills].sort((a, b) => b.weight - a.weight).map((s) => (
              <li key={s.name} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-paper-dim">{s.name}</span>
                <span className="font-mono text-xs text-paper-faint">{s.weight}%</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="px-1 text-sm leading-relaxed text-paper-faint">
          You&apos;ll get a match score, the skills {selected.name} tests that your resume doesn&apos;t show, and a day-by-day plan that fits the time you have left.
        </p>
      </aside>
    </div>
  );
}

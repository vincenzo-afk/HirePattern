"use client";
import { useEffect, useState } from "react";
import { companies } from "@/lib/companies";
import type { MockQuestion } from "@/lib/types";
import { postJSON } from "@/lib/client";
import QuestionText from "@/components/QuestionText";

const DIFF_STYLE: Record<MockQuestion["difficulty"], string> = {
  Easy: "border-signal/40 text-iris",
  Medium: "border-line-strong text-paper-dim",
  Hard: "border-gap/40 text-gap",
};

export default function MockPage() {
  const [company, setCompany] = useState(companies[0].slug);
  const [topic, setTopic] = useState("");
  const [qs, setQs] = useState<MockQuestion[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<number | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("company");
    if (c && companies.some((x) => x.slug === c)) setCompany(c);
  }, []);

  async function generate(fresh = false) {
    setBusy(true); setError(""); setOpen(null); setAnswer(null); setNote("");
    const key = `hp:seen:${company}`;
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(key) || "[]"); } catch { /* ignore */ }
    const { data, error } = await postJSON<{ questions: MockQuestion[]; recycled?: boolean; total?: number }>(
      "/api/mock", { company, topic, count: 5, exclude: seen, ...(fresh ? { fresh: true } : {}) });
    setBusy(false);
    if (error || !data) return setError(error ?? "Could not generate questions");
    setQs(data.questions);
    if (!fresh) {
      const ids = data.questions.map((q) => q.id);
      localStorage.setItem(key, JSON.stringify(Array.from(new Set([...(data.recycled ? [] : seen), ...ids])).slice(-400)));
      if (data.recycled) setNote(`You've seen every ${c.name} question for this filter. Starting a new shuffled round.`);
    }
  }

  const c = companies.find((x) => x.slug === company)!;
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-2">
        <h1 className="text-4xl font-semibold tracking-tight">Practice the way {c.name} asks.</h1>
      </header>

      <div className="card space-y-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr]">
          <select aria-label="Company" className="input" value={company}
            onChange={(e) => { setCompany(e.target.value); setQs([]); setTopic(""); setOpen(null); }}>
            {companies.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
          </select>
          <input aria-label="Topic" maxLength={100} className="input" placeholder="Topic (optional), e.g. pointers" value={topic} onChange={(e) => setTopic(e.target.value)} />
        </div>
        <div className="space-y-2">
          <p className="label">Common at {c.name}</p>
          <div className="flex flex-wrap gap-2">
            {c.question_types.map((q) => (
              <button key={q} onClick={() => setTopic(q)} aria-pressed={topic === q}
                className={`chip transition hover:border-paper-faint hover:text-paper ${topic === q ? "border-signal text-iris" : ""}`}>
                {q}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-[1.6fr_1fr]">
          <button className="btn py-3" disabled={busy} onClick={() => generate()}>{busy ? "Loading…" : qs.length ? "Next set" : `Get ${c.name} questions`}</button>
          <button className="btn-ghost py-3" disabled={busy} onClick={() => generate(true)}>Fresh AI questions</button>
        </div>
        {note && <p className="text-sm text-gap">{note}</p>}
        {error && <p role="alert" data-testid="error" className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{error}</p>}
      </div>

      {qs.length === 0 && !busy && (
        <p className="text-center text-sm text-paper-faint">Pick a topic (or leave it blank) and generate a set.</p>
      )}

      <ol aria-label="Questions" className="space-y-3">
        {qs.map((q, i) => (
          <li key={q.id ?? `${q.question}-${i}`} className="card glow fade-in space-y-3" style={{ "--d": `${i * 80}ms` } as React.CSSProperties}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-paper-faint">Q{String(i + 1).padStart(2, "0")}</span>
              <span className="chip py-0.5">{q.topic}</span>
              <span className={`chip py-0.5 ${DIFF_STYLE[q.difficulty] ?? ""}`}>{q.difficulty}</span>
              {q.round && <span className="text-xs text-paper-faint">{q.round}</span>}
              {q.source === "ai" && <span className="chip py-0.5 border-signal/40 text-iris">AI</span>}
            </div>
            <QuestionText text={q.question} />
            <div className="flex gap-4">
              <button className="text-sm text-iris hover:underline" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                {open === i ? "Hide hint" : "Show hint"}
              </button>
              {q.answer && <button className="text-sm text-paper-dim hover:text-paper hover:underline" aria-expanded={answer === i} onClick={() => setAnswer(answer === i ? null : i)}>
                {answer === i ? "Hide answer" : "Show answer"}
              </button>}
            </div>
            {open === i && <p className="fade-in rounded-xl bg-ink-3 px-3.5 py-2.5 text-sm text-paper-dim">{q.hint}</p>}
            {answer === i && <p className="fade-in whitespace-pre-wrap rounded-xl border-l-2 border-signal/60 bg-ink-3 px-3.5 py-2.5 text-sm leading-relaxed text-paper-dim">{q.answer}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}


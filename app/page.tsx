import { Fragment } from "react";
import Link from "next/link";
import { companies, getCompany } from "@/lib/companies";
import DotField from "@/components/DotField";
import Reveal from "@/components/Reveal";
import PatternPreview from "@/components/PatternPreview";

const STEPS = [
  { n: "01", title: "Pick the company", body: "Its rounds, the skills each one weighs, and the kinds of questions candidates commonly report." },
  { n: "02", title: "Add your resume", body: "Upload the PDF or paste it. We measure it against that company's pattern, skill by skill." },
  { n: "03", title: "Use the days you have", body: "Drive in 7 days or 30? The plan fits your deadline, spends it on the gaps worth the most marks, and tells you what to skip." },
];

const PAINS = [
  { title: "Every company tests differently", body: "Zoho goes deep on C pointers and puzzles; TCS NQT is speed aptitude; Amazon is DSA plus Leadership Principles. Generic prep spends weeks on the wrong rounds." },
  { title: "One attempt per company", body: "Fail a drive and that company is usually closed to you for the season. There is no second try to learn the pattern." },
  { title: "Drives are announced late", body: "Campus drives often come with a week or two of notice. A generic 3-month roadmap is useless when the test is next Friday." },
  { title: "No one to rehearse with", body: "Most students never speak an answer out loud before the real panel. The first mock interview is the real one." },
];

/** Splits a line into words that rise in one after another. */
function Words({ text, start = 0, className = "" }: { text: string; start?: number; className?: string }) {
  return (
    <span className={`rise ${className}`}>
      {text.split(" ").map((w, i) => (
        <Fragment key={i}><span style={{ "--i": start + i } as React.CSSProperties}>{w}</span>{" "}</Fragment>
      ))}
    </span>
  );
}

export default function Home() {

  return (
    <div className="space-y-28">
      {/* Hero */}
      <section className="relative -mx-4 px-4 pt-6 sm:-mx-6 sm:px-6 lg:pt-14">
        <DotField className="absolute inset-0 -top-8 h-[calc(100%+4rem)] w-full" />
        <div className="relative grid items-center gap-12 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <div className="space-y-7">
            <p className="fade-in inline-flex items-center gap-2 rounded-full border border-line-strong bg-ink-2 px-3 py-1 text-xs text-paper-dim">
              <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-signal" />
              {companies.length} companies mapped
            </p>
            <h1 className="text-[2.1rem] font-semibold leading-[1.05] [overflow-wrap:anywhere] min-[400px]:text-[2.5rem] tracking-[-0.03em] sm:text-6xl lg:text-[3.2rem] xl:text-[3.6rem]">
              <Words text="Stop prepping blindly." />
              <br />
              <Words text="Reverse-engineer" start={3} className="text-iris" />
              <Words text="your next placement." start={4} />
            </h1>
            <p className="fade-in max-w-xl text-lg leading-relaxed text-paper-dim" style={{ "--d": "450ms" } as React.CSSProperties}>
              Pick a company, add your resume and tell us when the drive is. HirePattern shows which of its tested
              skills you&apos;re missing, builds a plan that fits the days you have, then interviews you like the real panel.
            </p>
            <div className="fade-in flex flex-wrap gap-3" style={{ "--d": "600ms" } as React.CSSProperties}>
              <Link href="/analyze" className="btn px-6 py-3">Analyze my resume</Link>
              <Link href="/dashboard?demo=1" className="btn-ghost px-6 py-3">See the demo</Link>
            </div>
          </div>

          {/* Pattern readout preview */}
          <Reveal delay={250}>
            <PatternPreview items={[
              { company: getCompany("zoho")!, gap: "C pointers and memory, which make up 42% of this pattern." },
              { company: getCompany("tcs")!, gap: "timed aptitude and reasoning, half of the NQT, which coding projects don't show." },
              { company: getCompany("amazon")!, gap: "DSA depth and Leadership Principles stories for the bar-raiser." },
            ]} />
          </Reveal>
        </div>
      </section>

      {/* The problem */}
      <section className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-start">
        <Reveal className="space-y-4">
          <p className="label text-gap">The problem</p>
          <h2 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">The drive date lands. You have days, not months. You don&apos;t know what this company tests.</h2>
        </Reveal>
        <div className="grid gap-4 sm:grid-cols-2">
          {PAINS.map((p, i) => (
            <Reveal key={p.title} delay={i * 90} className="card space-y-2">
              <h3 className="font-semibold">{p.title}</h3>
              <p className="text-sm leading-relaxed text-paper-dim">{p.body}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="space-y-8">
        <Reveal as="h2" className="text-3xl font-semibold tracking-tight">Three steps, one company at a time.</Reveal>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.n} delay={i * 110} className="card glow space-y-3">
              <span className="font-mono text-sm text-iris">{s.n}</span>
              <h3 className="text-lg font-semibold">{s.title}</h3>
              <p className="text-sm leading-relaxed text-paper-dim">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* Companies */}
      <section className="space-y-8">
        <Reveal className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-3xl font-semibold tracking-tight">{companies.length} companies, mapped round by round.</h2>
          <p className="max-w-sm text-sm text-paper-faint">Weights are curated estimates of how much each skill counts across the rounds.</p>
        </Reveal>
        <Reveal className="card grid grid-cols-1 gap-x-10 p-2 sm:grid-cols-2 sm:p-3">
          {companies.map((c) => {
            const top = [...c.skills].sort((a, b) => b.weight - a.weight)[0];
            return (
              <Link key={c.slug} href={`/companies/${c.slug}`}
                className="group flex min-w-0 items-center gap-4 rounded-xl px-3 py-3 transition hover:bg-ink-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-strong bg-ink font-mono text-xs text-paper-dim transition group-hover:border-signal/50 group-hover:text-iris" aria-hidden="true">
                  {c.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <h3 className="truncate font-medium transition group-hover:text-iris">{c.name}</h3>
                  <span className="block truncate text-xs text-paper-faint">{c.role}</span>
                </span>
                <span className="hidden shrink-0 text-right min-[480px]:block">
                  <span className="block text-xs text-paper-dim">{top.name.replace(/\s*\(.*\)/, "")}</span>
                  <span className="font-mono text-[11px] text-paper-faint">{top.weight}% of the pattern</span>
                </span>
                <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-paper-faint transition group-hover:translate-x-0.5 group-hover:text-iris" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>
              </Link>
            );
          })}
        </Reveal>
      </section>

      {/* Closing CTA */}
      <Reveal as="section" className="card glow relative flex flex-col items-start justify-between gap-6 overflow-hidden border-line-strong p-8 sm:flex-row sm:items-center sm:p-10">
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold tracking-tight">Try it on the demo resume first.</h2>
          <p className="text-paper-dim">No account needed. Sign in only if you want your plan saved across devices.</p>
        </div>
        <Link href="/analyze" className="btn shrink-0 px-6 py-3">Open the analyzer</Link>
      </Reveal>
    </div>
  );
}

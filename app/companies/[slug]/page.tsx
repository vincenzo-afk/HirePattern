import Link from "next/link";
import { notFound } from "next/navigation";
import { companies, getCompany } from "@/lib/companies";
import SkillBars from "@/components/SkillBars";
import Reveal from "@/components/Reveal";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const c = getCompany((await params).slug);
  return c ? { title: `${c.name} interview pattern`, description: c.summary } : { title: "Company not found" };
}

export function generateStaticParams() {
  return companies.map((c) => ({ slug: c.slug }));
}

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const c = getCompany((await params).slug);
  if (!c) notFound();
  const skills = [...c.skills].sort((a, b) => b.weight - a.weight);
  return (
    <div className="space-y-8">
      <Link href="/" className="text-sm text-paper-faint hover:text-paper">← All companies</Link>

      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-3xl space-y-3">
          <p className="text-sm text-paper-faint">{c.role}</p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{c.name}</h1>
          <p className="text-lg leading-relaxed text-paper-dim">{c.summary}</p>
          <p className="text-xs text-paper-faint">Curated pattern from commonly reported interview experiences. Weights are estimates, not survey statistics.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/analyze?company=${c.slug}`} className="btn px-6 py-3">Check my gaps</Link>
          <Link href={`/mock?company=${c.slug}`} className="btn-ghost px-6 py-3">Practice questions</Link>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Reveal as="section" className="card glow">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">Skill weightage</h2>
            <span className="label">share of pattern</span>
          </div>
          <SkillBars data={skills} />
        </Reveal>
        <Reveal as="section" delay={120} className="card glow">
          <h2 className="mb-4 font-semibold">Rounds</h2>
          <ol className="relative space-y-4 border-l border-line pl-5">
            {c.rounds.map((r, i) => (
              <li key={r} className="relative">
                <span className="absolute -left-[27px] top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-signal bg-ink">
                  <span className="h-1.5 w-1.5 rounded-full bg-signal" />
                </span>
                <span className="font-mono text-xs text-paper-faint">Round {i + 1}</span>
                <p className="text-sm">{r}</p>
              </li>
            ))}
          </ol>
        </Reveal>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal as="section" className="card glow">
          <h2 className="mb-4 font-semibold">Question types</h2>
          <div className="flex flex-wrap gap-2">
            {c.question_types.map((q) => <span key={q} className="chip">{q}</span>)}
          </div>
        </Reveal>
        <Reveal as="section" delay={120} className="card glow">
          <h2 className="mb-4 font-semibold">Sample questions</h2>
          <ol className="space-y-3 text-sm">
            {c.sample_questions.map((q, i) => (
              <li key={q} className="flex gap-3">
                <span className="font-mono text-paper-faint">{String(i + 1).padStart(2, "0")}</span>
                <span className="text-paper-dim">{q}</span>
              </li>
            ))}
          </ol>
        </Reveal>
      </div>
    </div>
  );
}

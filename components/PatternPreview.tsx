"use client";
import { useState } from "react";
import Link from "next/link";
import type { Company } from "@/lib/types";

/** The hero's pattern readout: click a company tab and its skill weights re-animate. */
export default function PatternPreview({ items }: { items: { company: Company; gap: string }[] }) {
  const [i, setI] = useState(0);
  const { company: c, gap } = items[i];
  const skills = [...c.skills].sort((a, b) => b.weight - a.weight).slice(0, 4);
  const max = skills[0].weight;
  return (
    <div className="card glow space-y-5">
      <div className="flex items-center justify-between gap-3">
        <span className="label">Pattern readout</span>
        <div role="tablist" aria-label="Preview company" className="flex gap-1 rounded-lg border border-line-strong bg-ink p-0.5">
          {items.map((it, k) => (
            <button key={it.company.slug} role="tab" aria-selected={k === i} onClick={() => setI(k)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${k === i ? "bg-ink-4 text-paper shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "text-paper-faint hover:text-paper-dim"}`}>
              {it.company.name}
            </button>
          ))}
        </div>
      </div>
      <div key={c.slug} className="fade-in space-y-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-2xl font-semibold">{c.name}</p>
            <p className="text-sm text-paper-faint">{c.role}</p>
          </div>
          <span className="font-mono text-xs text-paper-faint">{c.rounds.length} rounds</span>
        </div>
        <ul className="space-y-3">
          {skills.map((s, k) => (
            <li key={s.name} className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className={k === 0 ? "text-paper" : "text-paper-dim"}>{s.name}</span>
                <span className="font-mono text-paper-faint">{s.weight}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-ink-4">
                <div className={`bar-grow h-1.5 rounded-full ${k === 0 ? "bg-gradient-to-r from-signal to-signal-hover shadow-[0_0_12px_rgba(113,112,255,.55)]" : "bg-paper-faint/50"}`}
                  style={{ width: `${(s.weight / max) * 100}%`, "--d": `${k * 90}ms` } as React.CSSProperties} />
              </div>
            </li>
          ))}
        </ul>
        <p className="border-t border-line pt-4 text-sm text-paper-dim"><span className="text-gap">Typical gap for a web developer:</span> {gap}</p>
        <Link href={`/companies/${c.slug}`} className="group inline-flex items-center gap-1 text-sm text-iris">
          Open the full {c.name} pattern <span aria-hidden="true" className="transition group-hover:translate-x-1">→</span>
        </Link>
      </div>
    </div>
  );
}

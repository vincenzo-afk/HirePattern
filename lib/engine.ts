import type { AnalysisResult, Company, MockQuestion, PlanDay, SkillScore } from "./types";
import { resourceFor } from "./resources";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

// The language "C" is a single letter, so it only counts as an item in a list
// ("C, Python", "Java | C", "C/C++"), case-sensitive: never "Grade: C", "Section C" or "Objective-C".
const LANG_C = /(?:^|[,|•/;(]\s*|\b(?:in|and|&)\s+)C(?=\s*(?:[,|•/;)]|\+\+|\s+(?:and|&)\s|$))/m;

export function findKeywords(text: string, keywords: string[]): string[] {
  const t = text.toLowerCase();
  return keywords.filter((k) => {
    if (k === "lang:c") return LANG_C.test(text);
    const kw = k.trim().toLowerCase();
    if (!kw) return false;
    return new RegExp(`(^|[^a-z0-9+#])${esc(kw)}($|[^a-z0-9+#])`).test(t);
  });
}

export function scoreSkills(resume: string, company: Company): SkillScore[] {
  return company.skills.map((s) => {
    const hits = Array.from(new Set(findKeywords(resume, s.keywords)));
    // Full credit needs 2 distinct signals (or all of them, if the skill only has 1 keyword).
    const need = Math.min(2, s.keywords.length);
    const yours = hits.length === 0 ? 15 : hits.length >= need ? 90 : 55;
    return { skill: s.name, required: 85, yours, weight: s.weight, evidence: hits };
  });
}

const PRACTICE_FOLLOW_UPS = [
  (skill: string) => `Before starting, redo every ${skill} question you got wrong last time`,
  (skill: string) => `Explain one ${skill} solution out loud, as you would in the interview`,
  (skill: string) => `Note the two ${skill} question types that slowed you down most`,
  (skill: string) => `Mix in 3 ${skill} questions from an earlier day to keep them fresh`,
  (skill: string) => `Time 5 ${skill} questions and compare with your previous attempt`,
];

const LATE_FORMATS = [" at mixed difficulty", " at hard difficulty", " from previous-year papers", " without looking at hints"];

export const MIN_DAYS = 5, MAX_DAYS = 30;
export const clampDays = (d: unknown) => {
  const n = Math.round(Number(d));
  return Number.isFinite(n) ? Math.max(MIN_DAYS, Math.min(MAX_DAYS, n)) : MAX_DAYS;
};
/** Mock/revision days at the end: 3 for a full sprint, fewer when time is short. */
export const mockDaysFor = (days: number) => (days >= 14 ? 3 : days >= 8 ? 2 : 1);

/**
 * Which skills to study when time is short. Every real gap gets at least 2 days when possible,
 * so with few days we triage: keep the gaps worth the most marks, skip the cheapest ones.
 */
export function triage(scores: SkillScore[], studyDays: number) {
  const value = (s: SkillScore) => s.weight * (s.required - s.yours);
  const sorted = [...scores].sort((a, b) => value(b) - value(a));
  const gaps = sorted.filter((s) => s.yours < 55);
  const cap = Math.max(1, Math.floor(studyDays / 2));
  const keepGaps = gaps.slice(0, cap);
  const skipped = gaps.slice(cap).map((s) => s.skill);
  // Strong skills get no days when there's no slack; with slack, they get light revision.
  const slack = studyDays - keepGaps.length * 2;
  const strong = slack > 0 ? sorted.filter((s) => s.yours >= 55).slice(0, Math.max(0, slack)) : [];
  return { keep: [...keepGaps, ...strong].slice(0, studyDays), skipped };
}

export function buildPlan(company: Company, scores: SkillScore[], days = MAX_DAYS): PlanDay[] {
  days = clampDays(days);
  const STUDY = days - mockDaysFor(days);
  // Allocate the study days by weighted gap; the last days are mocks/revision.
  scores = triage(scores, STUDY).keep;
  const gaps = scores.map((s) => ({ s, g: s.weight * Math.max(5, s.required - s.yours) }));
  const total = gaps.reduce((a, b) => a + b.g, 0);
  let alloc = gaps.map(({ s, g }) => ({ s, days: Math.max(1, Math.round((g / total) * STUDY)) }));
  let sum = alloc.reduce((a, b) => a + b.days, 0);
  alloc.sort((a, b) => b.s.weight * (b.s.required - b.s.yours) - a.s.weight * (a.s.required - a.s.yours));
  let i = 0;
  while (sum !== STUDY && alloc.length) {
    const a = alloc[i % alloc.length];
    if (sum > STUDY && a.days > 1) { a.days--; sum--; } else if (sum < STUDY) { a.days++; sum++; }
    i++;
    if (i > 1000) break;
  }
  const plan: PlanDay[] = [];
  let day = 1;
  for (const { s, days } of alloc) {
    for (let k = 0; k < days; k++) {
      const first = k === 0, timed = k > 0 && k === days - 1;
      const stage = first ? "Fundamentals" : timed ? "Timed practice" : `Practice set ${k}`;
      const link = resourceFor(s.skill);
      // Each stage gets its own work; practice volume ramps up so later days are harder.
      const tasks = first
        ? [
            { title: `Study the core concepts of ${s.skill}`, resource: link },
            { title: `Make a one-page cheat sheet of ${s.skill} definitions and patterns`, resource: "" },
          ]
        : timed
          ? [
              { title: `Timed set: 15 ${company.name}-style ${s.skill} questions in 30 minutes`, resource: link },
              { title: `Log your ${s.skill} accuracy and time per question; redo anything under 70%`, resource: "" },
            ]
          : [
              // Volume ramps 10 -> 20; once it's capped, later days change the kind of practice instead.
              { title: `Solve ${8 + 2 * Math.min(k, 6)} ${company.name}-style ${s.skill} questions${k > 6 ? LATE_FORMATS[(k - 7) % LATE_FORMATS.length] : ""}`, resource: link },
              { title: PRACTICE_FOLLOW_UPS[(k - 1) % PRACTICE_FOLLOW_UPS.length](s.skill), resource: "" },
            ];
      plan.push({ day: day++, focus: `${s.skill}: ${stage}`, tasks });
    }
  }
  const mocks = [
    `Full ${company.name} mock: ${company.rounds[0]}`,
    `Full ${company.name} mock: ${company.rounds[1] ?? "coding round"}`,
    "Interview rehearsal: project walk-through + HR questions",
  ];
  const nMock = mockDaysFor(days);
  for (const m of nMock === 3 ? mocks : nMock === 2 ? [mocks[0], mocks[2]] : [mocks[0]]) {
    plan.push({ day: day++, focus: "Mock & Revision", tasks: [{ title: m, resource: "" }, { title: "Review mistakes and revise weakest topic", resource: "" }] });
  }
  return plan;
}

export function matchScore(scores: SkillScore[]): number {
  const w = scores.reduce((a, s) => a + s.weight, 0);
  if (w <= 0) return 0;
  return Math.round(scores.reduce((a, s) => a + s.weight * Math.min(1, s.yours / s.required), 0) / w * 100);
}

export function analyzeLocal(resume: string, company: Company, days = MAX_DAYS): AnalysisResult {
  const scores = scoreSkills(resume, company);
  days = clampDays(days);
  const { skipped } = triage(scores, days - mockDaysFor(days));
  return {
    company: company.slug,
    generated_at: new Date().toISOString(),
    engine: "local",
    match_score: matchScore(scores),
    strengths: scores.filter((s) => s.yours >= 55).map((s) => `${s.skill}: your resume shows ${s.evidence.map((e) => (e === "lang:c" ? "C" : e)).join(", ")}`),
    missing_skills: scores.filter((s) => s.yours < 55).sort((a, b) => b.weight - a.weight).map((s) => ({
      skill: s.skill,
      reason: `${company.name} weights ${s.skill} at ${s.weight}% of its pattern, but nothing on your resume shows it.`,
    })),
    skill_scores: scores,
    plan: buildPlan(company, scores, days),
    days,
    skipped,
  };
}

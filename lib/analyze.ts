import type { AnalysisResult, Company, MockQuestion } from "./types";
import { analyzeLocal } from "./engine";
import { groqEnabled, groqJSON } from "./groq";
import { getBank } from "./questions";

const str = (v: unknown, max = 400): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => str(x)).filter((x): x is string => !!x) : [];

/** Groq refines the gap text and daily tasks; the deterministic engine stays the source of scores + plan shape. */
export async function analyze(resume: string, company: Company, days?: number): Promise<AnalysisResult> {
  const base = analyzeLocal(resume, company, days);
  if (!groqEnabled()) return base;
  try {
    const out = await groqJSON<Record<string, unknown>>(
      "You are a placement-prep analyst for Indian engineering students. Reply with JSON only.",
      `Company pattern: ${JSON.stringify({ name: company.name, rounds: company.rounds, skills: company.skills.map((s) => ({ name: s.name, weight: s.weight })), question_types: company.question_types })}
Resume:\n${resume.slice(0, 12000)}
Return {"strengths": string[], "missing_skills": [{"skill": one of the company skill names, "reason": specific one-sentence reason}], "plan_tasks": {"<day number>": "<task>"}}.
plan_tasks must cover every day 1-${base.plan.length}. Each day's focus is given below as "day: focus". Each task must be one concrete, measurable action for that focus that does NOT repeat the focus label, e.g. "Solve 15 pointer-arithmetic output questions and explain each" or "Write a SQL query set on joins: 10 problems on SQLBolt lessons 6-9".
${base.plan.map((d) => `${d.day}: ${d.focus}`).join("\n")}`
    );
    if (!out || typeof out !== "object" || Array.isArray(out)) throw new Error("Groq returned non-object JSON");

    // The engine decides WHICH skills are gaps (so the list always agrees with the radar chart);
    // Groq only supplies a more specific reason for those same skills.
    const reasons = new Map<string, string>();
    for (const m of Array.isArray(out.missing_skills) ? out.missing_skills : []) {
      if (!m || typeof m !== "object") continue;
      const skill = str((m as Record<string, unknown>).skill), reason = str((m as Record<string, unknown>).reason);
      if (skill && reason && !reasons.has(skill)) reasons.set(skill, reason);
    }
    let reasoned = 0;
    const missing = base.missing_skills.map((m) => {
      const r = reasons.get(m.skill);
      if (!r) return m;
      reasoned++;
      return { ...m, reason: r };
    });

    const tasks = out.plan_tasks && typeof out.plan_tasks === "object" && !Array.isArray(out.plan_tasks) ? (out.plan_tasks as Record<string, unknown>) : {};
    let used = 0;
    const plan = base.plan.map((d) => {
      const t = str(tasks[String(d.day)], 300);
      if (!t || t.toLowerCase() === d.focus.toLowerCase()) return d;
      used++;
      return { ...d, tasks: [{ title: t, resource: d.tasks[0].resource }, ...d.tasks.slice(1)] };
    });
    const strengths = strings(out.strengths).slice(0, 10);

    if (!used && !reasoned && !strengths.length) return base; // nothing usable came back
    return {
      ...base,
      engine: "groq",
      strengths: strengths.length ? strengths : base.strengths,
      missing_skills: missing,
      plan,
    };
  } catch (e) {
    console.error("Groq failed, using local engine:", e);
    return base;
  }
}

const DIFF: Record<string, MockQuestion["difficulty"]> = { easy: "Easy", medium: "Medium", hard: "Hard" };

/** Brand-new questions from the AI, told to avoid everything already in our bank. Empty if unavailable. */
export async function freshQuestions(company: Company, topic: string | undefined, count: number): Promise<MockQuestion[]> {
  if (!groqEnabled()) return [];
  const avoid = getBank(company.slug).map((q) => q.question.slice(0, 90));
  try {
    const out = await groqJSON<Record<string, unknown>>(
      "You write realistic, commonly-reported style campus-placement interview questions. Reply with JSON only.",
      `Write ${count} NEW ${company.name} (${company.role}) interview questions${topic ? ` on "${topic.slice(0, 100)}"` : ""}, covering its rounds: ${company.rounds.join("; ")}.
They must be different from all of these existing ones: ${JSON.stringify(avoid)}.
Each must be self-contained (coding: input/output; aptitude: all numbers). Seed for variety: ${Math.random().toString(36).slice(2, 8)}.
Return {"questions":[{"question":string,"topic":string,"difficulty":"Easy"|"Medium"|"Hard","hint":string,"answer":"2-4 sentence model answer"}]}`
    );
    return (Array.isArray(out?.questions) ? out.questions : [])
      .map((q, i): MockQuestion | null => {
        if (!q || typeof q !== "object") return null;
        const r = q as Record<string, unknown>;
        const question = str(r.question, 1500);
        if (!question) return null;
        return {
          id: `ai-${Date.now().toString(36)}-${i}`,
          question,
          topic: str(r.topic, 80) ?? topic ?? company.name,
          difficulty: DIFF[String(r.difficulty).toLowerCase()] ?? "Medium",
          hint: str(r.hint, 400) ?? "Think about how this is usually asked in this company's rounds.",
          answer: str(r.answer, 1200) ?? undefined,
          source: "ai",
        };
      })
      .filter((q): q is MockQuestion => !!q)
      .slice(0, count);
  } catch (e) {
    console.error("Groq failed generating fresh questions:", e);
    return [];
  }
}

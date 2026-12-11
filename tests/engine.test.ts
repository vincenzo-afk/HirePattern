import { describe, expect, it } from "vitest";
import { companies, getCompany } from "@/lib/companies";
import { analyzeLocal, findKeywords } from "@/lib/engine";
import { getBank, isHR, pickQuestions } from "@/lib/questions";
import { evaluateLocal } from "@/lib/interview";
import { DEMO_RESUME } from "@/lib/demo";

describe("company data", () => {
  it("has 20 companies with weights summing to 100", () => {
    expect(companies).toHaveLength(20);
    for (const s of ["tcs", "infosys", "zoho", "wipro", "cognizant", "accenture", "capgemini", "hcltech", "tech-mahindra", "ltimindtree", "amazon", "freshworks"])
      expect(getCompany(s), s).toBeDefined();
    for (const c of companies) expect(c.skills.reduce((a, s) => a + s.weight, 0)).toBe(100);
  });
  it("lookup is case-insensitive and rejects unknowns", () => {
    expect(getCompany("ZOHO")?.name).toBe("Zoho");
    expect(getCompany("netflix")).toBeUndefined();
  });
});

describe("keyword matching", () => {
  it("respects word boundaries", () => {
    expect(findKeywords("I know C++ and Java", ["c++", "java"])).toEqual(["c++", "java"]);
    expect(findKeywords("javascript", ["java"])).toEqual([]);
    expect(findKeywords("mysql", ["sql"])).toEqual([]);
  });
});

describe("analyzeLocal", () => {
  const zoho = getCompany("zoho")!;
  it("flags C & Pointers as a gap for a web-dev resume", () => {
    const r = analyzeLocal(DEMO_RESUME, zoho);
    expect(r.engine).toBe("local");
    expect(r.missing_skills.map((m) => m.skill)).toContain("C & Pointers");
    expect(r.missing_skills[0].skill).toBe("C & Pointers"); // highest weight first
    expect(r.match_score).toBeGreaterThan(0);
    expect(r.match_score).toBeLessThan(100);
  });
  it("produces exactly 30 consecutive days, last 3 being mocks", () => {
    for (const c of companies) {
      const r = analyzeLocal(DEMO_RESUME, c);
      expect(r.plan.map((d) => d.day)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
      expect(r.plan.slice(-3).every((d) => d.focus === "Mock & Revision")).toBe(true);
      for (const s of c.skills) expect(r.plan.some((d) => d.focus.startsWith(s.name))).toBe(true);
    }
  });
  it("a stronger resume scores higher", () => {
    const weak = analyzeLocal("I like computers and want a job in software.", zoho).match_score;
    const strong = analyzeLocal("C programming, pointers, malloc, embedded. DSA on LeetCode, Codeforces. LLD, system design. Puzzles, aptitude. Java OOP.", zoho).match_score;
    expect(strong).toBeGreaterThan(weak);
  });
});

describe("question banks", () => {
  it("every company has 20 questions with HR and technical ones", () => {
    for (const c of companies) {
      const b = getBank(c.slug);
      expect(b, c.slug).toHaveLength(20);
      expect(b.some(isHR), c.slug).toBe(true);
      expect(b.some((q) => !isHR(q)), c.slug).toBe(true);
    }
  });
  it("never repeats until the bank is exhausted, then recycles", () => {
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const { questions, recycled } = pickQuestions("tcs", { count: 5, exclude: seen });
      expect(recycled).toBe(false);
      for (const q of questions) { expect(seen).not.toContain(q.id); seen.push(q.id); }
    }
    expect(new Set(seen).size).toBe(20);
    const r = pickQuestions("tcs", { count: 5, exclude: seen });
    expect(r.recycled).toBe(true);
    expect(r.questions).toHaveLength(5);
  });
  it("filters by kind and topic", () => {
    expect(pickQuestions("zoho", { count: 10, kind: "hr" }).questions.every(isHR)).toBe(true);
    expect(pickQuestions("zoho", { count: 10, kind: "technical" }).questions.some(isHR)).toBe(false);
    expect(pickQuestions("zoho", { count: 3, topic: "quantum physics" }).questions).toHaveLength(3);
  });
});

describe("evaluateLocal", () => {
  it("scores a relevant detailed answer above an empty one", () => {
    const q = getBank("tcs")[0];
    const good = evaluateLocal(q, `${q.answer} ${q.answer}`);
    const bad = evaluateLocal(q, "I don't know");
    expect(good.score).toBeGreaterThan(bad.score);
    expect(bad.score).toBeGreaterThanOrEqual(0);
    expect(good.score).toBeLessThanOrEqual(10);
  });
});

describe("conversational interviewer", () => {
  it("detects requests to repeat, not real answers", async () => {
    const { wantsRepeat } = await import("@/lib/interview");
    for (const t of ["Can you repeat the question?", "Sorry, I didn't catch that", "Pardon?", "say that again please"]) expect(wantsRepeat(t), t).toBe(true);
    for (const t of ["A repeat-until loop runs at least once because the condition is checked after the body executes, unlike while loops.", "Polymorphism means one interface, many forms"]) expect(wantsRepeat(t), t).toBe(false);
  });
  it("local scoring always gives a spoken reply", () => {
    const q = getBank("zoho")[0];
    expect(evaluateLocal(q, q.answer).reply.length).toBeGreaterThan(5);
    expect(evaluateLocal(q, "").reply).toMatch(/didn't quite catch/);
  });
});

describe("deadline-aware plans", () => {
  const z = getCompany("zoho")!;
  const web = "HTML, CSS, JavaScript, React, Node.js projects";
  it("plan length always equals the days until the drive", () => {
    for (let d = 5; d <= 30; d++) {
      const r = analyzeLocal(web, z, d);
      expect(r.plan.map((p) => p.day)).toEqual(Array.from({ length: d }, (_, i) => i + 1));
      expect(r.days).toBe(d);
      for (const p of r.plan) expect(p.tasks.length).toBeGreaterThan(0);
    }
  });
  it("with little time it skips the cheapest gaps, never the most valuable one", () => {
    const short = analyzeLocal(web, z, 5), full = analyzeLocal(web, z, 30);
    expect(short.skipped!.length).toBeGreaterThan(0);
    expect(full.skipped).toEqual([]);
    const top = [...short.skill_scores].sort((a, b) => b.weight * (b.required - b.yours) - a.weight * (a.required - a.yours))[0].skill;
    expect(short.skipped).not.toContain(top);
    expect(short.plan.some((p) => p.focus.startsWith(top))).toBe(true);
    const planned = new Set(short.plan.map((p) => p.focus.split(":")[0]));
    for (const s of short.skipped!) expect(planned.has(s)).toBe(false);
  });
  it("clamps out-of-range days", () => {
    expect(analyzeLocal(web, z, 2).plan).toHaveLength(5);
    expect(analyzeLocal(web, z, 99).plan).toHaveLength(30);
  });
});

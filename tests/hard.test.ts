import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as analyzePOST } from "@/app/api/analyze/route";
import { POST as mockPOST } from "@/app/api/mock/route";
import { POST as parsePOST } from "@/app/api/parse-resume/route";
import { companies, getCompany } from "@/lib/companies";
import { analyzeLocal, buildPlan, findKeywords, scoreSkills } from "@/lib/engine";
import { DEMO_RESUME } from "@/lib/demo";
import type { Company } from "@/lib/types";

const req = (body: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
const groqReturns = (content: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }] }))));

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); delete process.env.GROQ_API_KEY; });

describe("malformed Groq output never breaks the response", () => {
  const cases: [string, unknown][] = [
    ["non-JSON", "sorry I cannot"],
    ["null fields", { strengths: null, missing_skills: null, plan_tasks: null }],
    ["wrong types", { strengths: "React", missing_skills: "everything", plan_tasks: ["a", "b"] }],
    ["objects instead of strings", { strengths: [{ x: 1 }, 5], missing_skills: [{ skill: "Aptitude", reason: { a: 1 } }], plan_tasks: { "1": { t: 1 }, "2": 42 } }],
    ["empty object", {}],
  ];
  for (const [name, content] of cases) {
    it(name, async () => {
      process.env.GROQ_API_KEY = "k";
      vi.spyOn(console, "error").mockImplementation(() => {});
      groqReturns(content);
      const res = await analyzePOST(req({ company: "tcs", resume: DEMO_RESUME }));
      expect(res.status).toBe(200);
      const j = await res.json();
      expect(j.plan).toHaveLength(30);
      for (const s of j.strengths) expect(typeof s).toBe("string");
      for (const m of j.missing_skills) { expect(typeof m.skill).toBe("string"); expect(typeof m.reason).toBe("string"); }
      for (const d of j.plan) for (const t of d.tasks) expect(typeof t.title).toBe("string");
    });
  }

  it("keeps valid day tasks even when others are junk", async () => {
    process.env.GROQ_API_KEY = "k";
    groqReturns({ strengths: ["x"], missing_skills: [], plan_tasks: { "1": "Solve 20 percentage problems", "2": 42, "999": "ignored" } });
    const j = await (await analyzePOST(req({ company: "tcs", resume: DEMO_RESUME }))).json();
    expect(j.engine).toBe("groq");
    expect(j.plan[0].tasks[0].title).toBe("Solve 20 percentage problems");
    expect(typeof j.plan[1].tasks[0].title).toBe("string");
  });

  it("mock: drops malformed questions and normalizes difficulty", async () => {
    process.env.GROQ_API_KEY = "k";
    groqReturns({ questions: [{ question: "Q1?", topic: "C", difficulty: "extreme", hint: "h" }, { foo: 1 }, "str", { question: "Q2?" }] });
    const j = await (await mockPOST(req({ company: "zoho", count: 5, fresh: true }))).json();
    expect(j.questions.map((q: { question: string }) => q.question)).toEqual(["Q1?", "Q2?"]);
    for (const q of j.questions) {
      expect(["Easy", "Medium", "Hard"]).toContain(q.difficulty);
      expect(typeof q.topic).toBe("string");
      expect(typeof q.hint).toBe("string");
    }
  });

  it("mock: all-junk Groq output falls back to local questions", async () => {
    process.env.GROQ_API_KEY = "k";
    groqReturns({ questions: [{ nope: 1 }] });
    const j = await (await mockPOST(req({ company: "zoho" }))).json();
    expect(j.questions.length).toBeGreaterThan(0);
  });
});

describe("Groq network failures", () => {
  it("times out a hung request and falls back", async () => {
    process.env.GROQ_API_KEY = "k";
    process.env.GROQ_TIMEOUT_MS = "50";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn((_u: string, init?: RequestInit) => new Promise((_r, rej) => {
      init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
    })));
    const t = Date.now();
    const j = await (await analyzePOST(req({ company: "tcs", resume: DEMO_RESUME }))).json();
    delete process.env.GROQ_TIMEOUT_MS;
    expect(j.engine).toBe("local");
    expect(Date.now() - t).toBeLessThan(2000);
  });
  it("survives fetch throwing (DNS / offline)", async () => {
    process.env.GROQ_API_KEY = "k";
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect((await (await analyzePOST(req({ company: "tcs", resume: DEMO_RESUME }))).json()).engine).toBe("local");
    expect((await mockPOST(req({ company: "tcs" }))).status).toBe(200);
  });
});

describe("hostile / odd API input", () => {
  it("rejects non-string topic instead of crashing", async () => {
    for (const topic of [{ a: 1 }, 123, ["x"]]) {
      const res = await mockPOST(req({ company: "zoho", topic }));
      expect(res.status).toBe(400);
    }
  });
  it("rejects non-string company", async () => {
    expect((await analyzePOST(req({ company: ["zoho"], resume: DEMO_RESUME }))).status).toBe(400);
    expect((await mockPOST(req({ company: { slug: "zoho" } }))).status).toBe(400);
  });
  it("rejects huge resumes", async () => {
    expect((await analyzePOST(req({ company: "tcs", resume: "a ".repeat(60_000) }))).status).toBe(413);
  });
  it("rejects JSON null / array bodies", async () => {
    expect((await analyzePOST(req(null))).status).toBe(400);
    expect((await analyzePOST(req([1, 2]))).status).toBe(400);
  });
  it("rejects unsupported file types for resume upload", async () => {
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array([0x50, 0x4b, 3, 4])], "resume.docx"));
    expect((await parsePOST(new Request("http://x", { method: "POST", body: fd }))).status).toBe(415);
  });
  it("accepts uppercase .PDF extension", async () => {
    const { readFileSync } = await import("fs");
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(readFileSync("tests/fixtures/resume.pdf"))], "RESUME.PDF"));
    const res = await parsePOST(new Request("http://x", { method: "POST", body: fd }));
    expect(res.status).toBe(200);
  });
  it("rejects non-multipart upload", async () => {
    expect((await parsePOST(req({ file: "x" }))).status).toBe(400);
  });
});

describe("engine edge cases", () => {
  it("keyword matching handles punctuation and case", () => {
    expect(findKeywords("SKILLS:C/C++,JAVA;Python.", ["lang:c", "c++", "java", "python"])).toEqual(["lang:c", "c++", "java", "python"]);
    expect(findKeywords("", ["lang:c"])).toEqual([]);
    expect(findKeywords("regex (.*) chars", ["(.*)"])).toEqual(["(.*)"]);
  });
  it("is deterministic", () => {
    const z = getCompany("zoho")!;
    const a = analyzeLocal(DEMO_RESUME, z), b = analyzeLocal(DEMO_RESUME, z);
    expect({ ...a, generated_at: "" }).toEqual({ ...b, generated_at: "" });
  });
  it("plan is always 30 days for any number of skills (1..40)", () => {
    for (let n = 1; n <= 40; n++) {
      const c: Company = { ...getCompany("tcs")!, skills: Array.from({ length: n }, (_, i) => ({ name: `S${i}`, weight: 1 + (i % 7), keywords: [`k${i}`] })) };
      const plan = buildPlan(c, scoreSkills("", c));
      expect(plan.map((d) => d.day)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    }
  });
  it("biggest weighted gap gets the most days", () => {
    for (const c of companies) {
      const r = analyzeLocal("nothing relevant", c);
      const top = [...c.skills].sort((a, b) => b.weight - a.weight)[0].name;
      const days = (n: string) => r.plan.filter((d) => d.focus.startsWith(n + ":")).length;
      for (const s of c.skills) expect(days(top)).toBeGreaterThanOrEqual(days(s.name));
    }
  });
  it("perfect resume reaches 100% and has no gaps", () => {
    for (const c of companies) {
      const all = c.skills.flatMap((s) => s.keywords).map((k) => (k === "lang:c" ? "C" : k)).join(", ");
      const r = analyzeLocal(all, c);
      expect(r.missing_skills).toEqual([]);
      expect(r.match_score).toBe(100);
    }
  });
  it("empty resume scores low and every skill is a gap", () => {
    for (const c of companies) {
      const r = analyzeLocal("", c);
      expect(r.missing_skills).toHaveLength(c.skills.length);
      expect(r.match_score).toBeLessThan(25);
    }
  });
});

describe("data integrity", () => {
  it("every company is complete and slugs are unique", () => {
    expect(new Set(companies.map((c) => c.slug)).size).toBe(companies.length);
    for (const c of companies) {
      expect(c.rounds.length).toBeGreaterThanOrEqual(2);
      expect(c.sample_questions.length).toBeGreaterThanOrEqual(4);
      expect(new Set(c.skills.map((s) => s.name)).size).toBe(c.skills.length);
      for (const s of c.skills) { expect(s.keywords.length).toBeGreaterThan(0); expect(s.weight).toBeGreaterThan(0); }
    }
  });
});

describe("rate limiting", () => {
  it("returns 429 after the per-minute limit, per IP", async () => {
    process.env.RATE_LIMIT_PER_MIN = "3";
    const r = (ip: string) => new Request("http://x", { method: "POST", body: JSON.stringify({ company: "zoho" }), headers: { "x-forwarded-for": ip } });
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await mockPOST(r("9.9.9.9"))).status);
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    expect((await mockPOST(r("8.8.8.8"))).status).toBe(200);
    process.env.RATE_LIMIT_PER_MIN = "100000";
  });
});

describe("audit regressions", () => {
  it("the language C is only detected as a list item", () => {
    const yes = ["Skills: Java, C, Python", "Languages: C/C++", "Java | C", "Proficient in C and Python", "Python, C", "Skills • C • Java"];
    const no = ["Grade: C", "Section C, Room 4", "Objective-C developer", "C# developer", "C.G.P.A 8.2", "Vitamin C", "c, lowercase prose"];
    for (const t of yes) expect(findKeywords(t, ["lang:c"]), t).toEqual(["lang:c"]);
    for (const t of no) expect(findKeywords(t, ["lang:c"]), t).toEqual([]);
  });

  it("everyday words don't count as CS skills", () => {
    const prose = "Cleared the hiring process. Wrote a Twitter thread. I am a logical thinker. Grade: C. I love coding.";
    for (const c of companies) {
      const r = analyzeLocal(prose, c);
      expect(r.strengths, c.slug).toEqual([]);
    }
  });

  it("one language mention doesn't also count as OOP knowledge", () => {
    const tcs = getCompany("tcs")!;
    const oop = scoreSkills("Java, Python", tcs).find((s) => s.skill === "OOP")!;
    expect(oop.evidence).toEqual([]);
  });

  it("matchScore never divides by zero", async () => {
    const { matchScore } = await import("@/lib/engine");
    expect(matchScore([])).toBe(0);
  });
});

describe("rate limiter cannot be bypassed by spoofing headers", () => {
  it("ignores the client-supplied first x-forwarded-for entry", async () => {
    const { clientIp } = await import("@/lib/http");
    const r = (h: Record<string, string>) => new Request("http://x", { headers: h });
    expect(clientIp(r({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" }))).toBe("203.0.113.7");
    expect(clientIp(r({ "x-forwarded-for": "6.6.6.6", "x-real-ip": "203.0.113.7" }))).toBe("203.0.113.7");
  });
  it("rotating fake IPs still hits the limit", async () => {
    process.env.RATE_LIMIT_PER_MIN = "3";
    const codes = [];
    for (let i = 0; i < 5; i++) {
      const req = new Request("http://x", { method: "POST", body: JSON.stringify({ company: "zoho" }), headers: { "x-forwarded-for": `10.0.0.${i}, 198.51.100.9` } });
      codes.push((await mockPOST(req)).status);
    }
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    process.env.RATE_LIMIT_PER_MIN = "100000";
  });
});

describe("every company produces a sane analysis", () => {
  for (const c of companies) {
    it(c.slug, () => {
      const r = analyzeLocal(DEMO_RESUME, c);
      expect(r.plan).toHaveLength(30);
      expect(r.match_score).toBeGreaterThanOrEqual(0);
      expect(r.match_score).toBeLessThanOrEqual(100);
      for (const d of r.plan) for (const t of d.tasks) if (t.resource) expect(t.resource).toMatch(/^https:\/\//);
      expect(new Set(r.missing_skills.map((m) => m.skill)).size).toBe(r.missing_skills.length);
    });
  }
});

describe("plan content is varied, not one sentence repeated", () => {
  it("no task text repeats more than 4 times, and practice volume ramps up", () => {
    for (const c of companies) {
      const r = analyzeLocal(DEMO_RESUME, c);
      const counts = new Map<string, number>();
      for (const d of r.plan) for (const t of d.tasks) counts.set(t.title, (counts.get(t.title) ?? 0) + 1);
      expect(Math.max(...counts.values()), c.slug).toBeLessThanOrEqual(4);
    }
    const z = analyzeLocal("", getCompany("zoho")!);
    const n = (focus: string) => Number(z.plan.find((d) => d.focus === focus)!.tasks[0].title.match(/Solve (\d+)/)![1]);
    expect(n("C & Pointers: Practice set 3")).toBeGreaterThan(n("C & Pointers: Practice set 1"));
  });
});

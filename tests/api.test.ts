import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as analyzePOST } from "@/app/api/analyze/route";
import { POST as mockPOST } from "@/app/api/mock/route";
import { DEMO_RESUME } from "@/lib/demo";

const req = (body: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

afterEach(() => { vi.unstubAllGlobals(); delete process.env.GROQ_API_KEY; });

describe("/api/analyze", () => {
  it("validates input", async () => {
    expect((await analyzePOST(req({ company: "nope", resume: DEMO_RESUME }))).status).toBe(400);
    expect((await analyzePOST(req({ company: "tcs", resume: "short" }))).status).toBe(400);
    for (const days of [4, 31, 7.5, "7", -1]) expect((await analyzePOST(req({ company: "tcs", resume: DEMO_RESUME, days }))).status, String(days)).toBe(400);
    const short = await (await analyzePOST(req({ company: "zoho", resume: DEMO_RESUME, days: 7 }))).json();
    expect(short.plan).toHaveLength(7);
    expect(short.days).toBe(7);
    expect((await analyzePOST(new Request("http://x", { method: "POST", body: "not json" }))).status).toBe(400);
  });
  it("returns a local analysis without a Groq key", async () => {
    const res = await analyzePOST(req({ company: "tcs", resume: DEMO_RESUME }));
    const j = await res.json();
    expect(res.status).toBe(200);
    expect(j.engine).toBe("local");
    expect(j.plan).toHaveLength(30);
  });
  it("uses Groq output when a key is set", async () => {
    process.env.GROQ_API_KEY = "test";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      strengths: ["React projects"], missing_skills: [{ skill: "Aptitude", reason: "No quant prep shown" }, { skill: "Made Up", reason: "x" }],
      plan_tasks: { "1": "Do 20 percentage problems" } }) } }] })));
    vi.stubGlobal("fetch", fetchMock);
    const j = await (await analyzePOST(req({ company: "tcs", resume: DEMO_RESUME }))).json();
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("api.groq.com");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test");
    expect(j.engine).toBe("groq");
    // Gap SET comes from the engine; Groq only rewrites the reason. Unknown skills are ignored.
    const gaps = j.missing_skills.map((m: { skill: string }) => m.skill);
    expect(gaps).toContain("Aptitude");
    expect(gaps).not.toContain("Made Up");
    expect(j.missing_skills.find((m: { skill: string }) => m.skill === "Aptitude").reason).toBe("No quant prep shown");
    expect(j.plan[0].tasks[0].title).toBe("Do 20 percentage problems");
    expect(j.plan).toHaveLength(30);
  });
  it("falls back to local when Groq errors", async () => {
    process.env.GROQ_API_KEY = "test";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("rate limited", { status: 429 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const j = await (await analyzePOST(req({ company: "tcs", resume: DEMO_RESUME }))).json();
    expect(j.engine).toBe("local");
  });
});

describe("Groq model discovery", () => {
  it("switches to a live model when the configured one is retired", async () => {
    process.env.GROQ_API_KEY = "test";
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const models: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "whisper-large-v3" }, { id: "openai/gpt-oss-120b" }] }));
      const m = JSON.parse(String(init!.body)).model;
      models.push(m);
      if (m !== "openai/gpt-oss-120b") return new Response('{"error":{"code":"model_not_found","message":"The model does not exist"}}', { status: 404 });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"questions":[{"question":"Q?","topic":"C","difficulty":"Easy","hint":"h"}]}' } }] }));
    }));
    const j = await (await mockPOST(req({ company: "zoho", count: 1, fresh: true }))).json();
    expect(models).toEqual(["llama-3.3-70b-versatile", "openai/gpt-oss-120b"]);
    expect(j.questions[0].question).toBe("Q?");
  });
});

describe("/api/mock", () => {
  it("rejects unknown company and returns questions", async () => {
    expect((await mockPOST(req({ company: "x" }))).status).toBe(400);
    const j = await (await mockPOST(req({ company: "zoho", count: 3 }))).json();
    expect(j.questions).toHaveLength(3);
  });
});

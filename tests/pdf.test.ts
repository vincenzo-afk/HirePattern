import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/parse-resume/route";

const pdf = readFileSync(path.join(__dirname, "fixtures/resume.pdf"));
const upload = (name: string, data: Buffer | string) => {
  const fd = new FormData();
  fd.append("file", new File([new Uint8Array(Buffer.from(data))], name));
  return new Request("http://x", { method: "POST", body: fd });
};

describe("/api/parse-resume", () => {
  it("extracts text from a PDF", async () => {
    const res = await POST(upload("resume.pdf", pdf));
    const j = await res.json();
    expect(res.status).toBe(200);
    expect(j.text).toContain("C programming");
    expect(j.text).toContain("LeetCode");
  });
  it("reads .txt files", async () => {
    const j = await (await POST(upload("r.txt", "Skills: Java, SQL"))).json();
    expect(j.text).toBe("Skills: Java, SQL");
  });
  it("rejects missing, corrupt and oversized files", async () => {
    expect((await POST(new Request("http://x", { method: "POST", body: new FormData() }))).status).toBe(400);
    expect((await POST(upload("bad.pdf", "not a pdf"))).status).toBe(422);
    expect((await POST(upload("big.pdf", Buffer.alloc(6 * 1024 * 1024)))).status).toBe(413);
  });
});

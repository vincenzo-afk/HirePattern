import { expect, test } from "@playwright/test";
import { readFileSync } from "fs";

// Live tests against the configured Supabase project. Run `npm run seed` first.
const env = Object.fromEntries(
  readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL, SECRET = env.SUPABASE_SECRET_KEY, PUB = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const EMAIL = "judge@hirepattern.com", PASSWORD = env.DEMO_PASSWORD;
const rest = (path: string, key: string) => fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });

test.describe("Supabase accounts + sync", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeAll(async () => {
    test.skip(!URL_ || !SECRET, "Supabase not configured");
    const r = await rest("study_plans?limit=1", SECRET);
    test.skip(r.status === 404, "Schema not applied: run supabase/schema.sql");
  });

  // The tests bring their own data and leave none behind: the demo account starts and ends with
  // no saved plans. Scoped to the demo user's id so real users' plans are never touched.
  const H = () => ({ apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" });
  const demoId = async () => {
    const { users } = await (await fetch(`${URL_}/auth/v1/admin/users?per_page=1000`, { headers: H() })).json();
    const id = users?.find((u: { email: string }) => u.email === EMAIL)?.id;
    if (!id) throw new Error("Demo user missing: run npm run seed");
    return id as string;
  };
  const cleanup = async () => {
    const r = await fetch(`${URL_}/rest/v1/study_plans?user_id=eq.${await demoId()}`, { method: "DELETE", headers: H() });
    if (!r.ok) throw new Error(`cleanup failed: ${r.status}`);
  };
  test.beforeAll(async ({ request }) => {
    await cleanup();
    // Fixture: a Zoho plan in the cloud, built by the app's own analyze API.
    const analysis = await (await request.post("/api/analyze", { data: { company: "zoho", resume: "Skills: JavaScript, React, Node.js, HTML, CSS, Python, MySQL. Projects: canteen app." } })).json();
    const r = await fetch(`${URL_}/rest/v1/study_plans`, { method: "POST", headers: H(), body: JSON.stringify({ user_id: await demoId(), company_slug: "zoho", analysis, done: {} }) });
    if (!r.ok) throw new Error(`fixture insert failed: ${r.status}`);
  });
  test.afterAll(cleanup);

  test("anonymous users cannot read study plans (RLS)", async () => {
    const r = await rest("study_plans?select=*", PUB);
    expect(await r.json()).toEqual([]);
    const c = await (await rest("company_data?select=slug", PUB)).json();
    expect(c.length).toBe(20);
  });

  test("wrong password shows an error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill("definitely-wrong");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByTestId("error")).toHaveText("Wrong email or password.");
  });

  test("sign in -> cloud plan loads -> progress saves to DB -> sign out clears", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByTestId("user-email")).toHaveText(EMAIL);
    await expect(page.getByRole("heading", { name: "Your Zoho prep" })).toBeVisible();

    const day = page.getByLabel("Mark day 10 complete");
    const was = await day.isChecked();
    await day.setChecked(!was);
    await expect.poll(async () => {
      const rows = await (await rest(`study_plans?company_slug=eq.zoho&select=done,user_id`, SECRET)).json();
      const id = (await (await fetch(`${URL_}/auth/v1/admin/users?per_page=1000`, { headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` } })).json()).users.find((u: { email: string }) => u.email === EMAIL).id;
      const own = rows.find((r: { user_id: string }) => r.user_id === id);
      return Boolean(own?.done?.["10"]);
    }, { timeout: 10_000 }).toBe(!was);

    // A fresh browser context (another device) sees the same progress.
    const other = await page.context().browser()!.newContext();
    const p2 = await other.newPage();
    await p2.goto("/login");
    await p2.getByLabel("Email").fill(EMAIL);
    await p2.getByLabel("Password").fill(PASSWORD);
    await p2.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(p2.getByLabel("Mark day 10 complete")).toBeChecked({ checked: !was });
    await other.close();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    await page.goto("/dashboard");
    await expect(page.getByText("No analysis yet.")).toBeVisible();
  });

  test("analysis made while signed in is saved to the cloud", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto("/analyze?company=wipro");
    await page.getByRole("button", { name: "Use demo resume" }).click();
    await page.getByRole("button", { name: /Find my gaps/ }).click();
    await expect(page.getByRole("heading", { name: "Your Wipro prep" })).toBeVisible();
    const rows = await (await rest(`study_plans?company_slug=eq.wipro&select=analysis`, SECRET)).json();
    expect(rows[0]?.analysis?.company).toBe("wipro");
  });

  test("another account's leftover local plans are never uploaded", async ({ page }) => {
    // Simulate a shared PC: someone else's plan is still in this browser after their session expired.
    await page.goto("/");
    const foreign = await page.evaluate(async () => {
      const r = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ company: "infosys", resume: "Someone else private resume: Java, SQL, DSA on LeetCode" }) });
      const a = await r.json();
      localStorage.setItem("hp:analysis:infosys", JSON.stringify(a));
      localStorage.setItem("hp:owner", "00000000-0000-0000-0000-000000000000");
      return a.company;
    });
    expect(foreign).toBe("infosys");
    await page.goto("/login");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByTestId("user-email")).toHaveText(EMAIL);
    const rows = await (await rest("study_plans?company_slug=eq.infosys&select=user_id", SECRET)).json();
    expect(rows).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("hp:analysis:infosys"))).toBeNull();
  });

  test("rapid clicks end with the database matching the screen", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(EMAIL);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto("/dashboard?company=zoho");
    const box = page.getByLabel("Mark day 7 complete");
    const start = await box.isChecked();
    for (let i = 0; i < 7; i++) await box.click({ delay: 0 }); // odd count: final state flips
    await expect(box).toBeChecked({ checked: !start });
    await expect.poll(async () => {
      const rows = await (await rest("study_plans?company_slug=eq.zoho&select=done,user_id", SECRET)).json();
      const { users } = await (await fetch(`${URL_}/auth/v1/admin/users?per_page=1000`, { headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}` } })).json();
      const id = users.find((u: { email: string }) => u.email === EMAIL).id;
      return Boolean(rows.find((r: { user_id: string }) => r.user_id === id)?.done?.["7"]);
    }, { timeout: 15_000 }).toBe(!start);
  });
});

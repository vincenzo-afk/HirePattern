import { expect, test } from "@playwright/test";
import path from "path";

test("landing lists all 20 companies and links to intel", async ({ page }) => {
  await page.goto("/");
  for (const n of ["TCS", "Infosys", "Zoho", "Wipro", "Cognizant", "Accenture", "Capgemini", "HCLTech", "Tech Mahindra", "LTIMindtree", "Amazon", "Freshworks", "Google", "Microsoft", "Flipkart", "Goldman Sachs", "Deloitte", "IBM", "Oracle", "Walmart Global Tech"]) await expect(page.getByRole("heading", { name: n, exact: true })).toBeVisible();
  await page.getByRole("link", { name: /Zoho/ }).first().click();
  await expect(page).toHaveURL(/\/companies\/zoho/);
  await expect(page.getByText("C & Pointers").first()).toBeVisible();
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
});

test("upload PDF -> analysis -> dashboard -> progress persists", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/analyze?company=zoho");
  await expect(page.getByLabel("Target company")).toHaveValue("zoho");
  await page.getByLabel("Upload resume").setInputFiles(path.join(__dirname, "../tests/fixtures/resume.pdf"));
  await expect(page.getByLabel("Resume text")).toHaveValue(/C programming/);
  await page.getByRole("button", { name: /Find my gaps/ }).click();
  await expect(page).toHaveURL(/\/dashboard\?company=zoho/);
  await expect(page.getByRole("heading", { name: "Your Zoho prep" })).toBeVisible();
  await expect(page.getByTestId("match-score")).toHaveText(/\d+%/);
  await expect(page.locator(".recharts-radar")).toHaveCount(2);
  await expect(page.getByRole("checkbox")).toHaveCount(30);
  await page.getByLabel("Mark day 1 complete").check();
  await page.getByLabel("Mark day 2 complete").check();
  await expect(page.getByText("2/30")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Mark day 1 complete")).toBeChecked();
  await expect(page.getByText("2/30")).toBeVisible();
  expect(errors).toEqual([]);
});

test("demo dashboard works with no prior data", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByText("No analysis yet.")).toBeVisible();
  await page.getByRole("link", { name: "Load demo" }).click();
  await expect(page.getByRole("heading", { name: "Your Zoho prep" })).toBeVisible();
  await expect(page.getByText("What you are missing")).toBeVisible();
  await expect(page.getByText("C & Pointers:", { exact: true })).toBeVisible();
});

test("paste-resume validation and demo resume button", async ({ page }) => {
  await page.goto("/analyze");
  const go = page.getByRole("button", { name: /Find my gaps/ });
  await expect(go).toBeDisabled();
  await page.getByRole("button", { name: "Use demo resume" }).click();
  await expect(go).toBeEnabled();
  await page.getByLabel("Target company").selectOption("tcs");
  await go.click();
  await expect(page.getByRole("heading", { name: "Your TCS prep" })).toBeVisible();
});

test("mock: bank questions never repeat across sets, with hints and answers", async ({ page }) => {
  await page.goto("/mock?company=zoho");
  const seen = new Set<string>();
  await page.getByRole("button", { name: /Get Zoho questions/ }).click();
  for (let set = 0; set < 4; set++) {
    if (set) {
      const before = await page.locator("ol > li [data-q]").first().textContent();
      await page.getByRole("button", { name: "Next set" }).click();
      await expect(page.locator("ol > li [data-q]").first()).not.toHaveText(before!);
    }
    await expect(page.locator("ol > li")).toHaveCount(5);
    for (const t of await page.locator("ol > li [data-q]").allTextContents()) {
      const q = t.replace(/^\d+\. /, "");
      expect(seen.has(q), q).toBe(false);
      seen.add(q);
    }
  }
  expect(seen.size).toBe(20);
  await page.getByRole("button", { name: "Show hint" }).first().click();
  await page.getByRole("button", { name: "Show answer" }).first().click();
  await expect(page.locator("ol > li").first().locator("p.rounded-xl")).toHaveCount(2);
  await page.getByRole("button", { name: "Next set" }).click();
  await expect(page.getByText(/seen every Zoho question/)).toBeVisible();
});

test("interview: typed-answer flow produces a report", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/interview?company=tcs");
  await page.getByLabel("Number of questions").selectOption("3");
  await page.getByRole("radio", { name: "Technical" }).click();
  await page.getByLabel("I agree to share audio and snapshots").check();
  await page.getByRole("button", { name: /Start interview/ }).click();
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId("interview-question")).not.toBeEmpty();
    const skip = page.getByRole("button", { name: "Skip to answer" });
    await skip.click({ timeout: 3000 }).catch(() => {});
    await page.getByLabel("Your answer").fill("I would explain the concept with an example, its time complexity, edge cases, and how I used it in my project.");
    await page.getByRole("button", { name: "Submit answer" }).click();
    await expect(page.getByText(/Reviewing your answer/)).toBeHidden({ timeout: 20000 });
  }
  await expect(page.getByRole("heading", { name: "Interview report" })).toBeVisible();
  await expect(page.getByTestId("interview-score")).toContainText("/10");
  await expect(page.locator("ol > li")).toHaveCount(3);
});

test("unknown company 404s", async ({ page }) => {
  const r = await page.goto("/companies/netflix");
  expect(r?.status()).toBe(404);
  await expect(page.getByText("Page not found.")).toBeVisible();
});

test("demo shows a deadline-aware plan with deliberate skips, identical on every visit", async ({ page, context }) => {
  await page.goto("/dashboard?demo=1");
  await expect(page.getByRole("heading", { name: "9-day plan" })).toBeVisible();
  await expect(page.getByTestId("skipped")).toContainText("Skipping on purpose");
  await expect(page.getByRole("checkbox")).toHaveCount(9);
  const score = await page.getByTestId("match-score").textContent();
  const p2 = await context.browser()!.newPage();
  await p2.goto(page.url());
  await expect(p2.getByTestId("match-score")).toHaveText(score!);
  await p2.close();
});

test("analyze with a 7-day deadline builds a 7-day plan", async ({ page }) => {
  await page.goto("/analyze");
  await page.getByRole("button", { name: "Next week" }).click();
  await page.getByRole("button", { name: "Use demo resume" }).click();
  await page.getByRole("button", { name: /build my 7-day plan/ }).click();
  await expect(page.getByRole("heading", { name: "7-day plan" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(7);
});

test("interview room fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/interview");
  await page.getByLabel("I agree to share audio and snapshots").check();
  await page.getByRole("button", { name: /Start interview/ }).click();
  await expect(page.getByRole("button", { name: "End interview" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test("clear my data wipes plans, progress and interview reports from this browser", async ({ page }) => {
  await page.goto("/dashboard?demo=1");
  await page.getByLabel("Mark day 1 complete").check();
  await page.evaluate(() => localStorage.setItem("hp:interviews", JSON.stringify([{ id: "x", company: "tcs", mode: "mixed", at: new Date().toISOString(), items: [] }])));
  await page.getByRole("button", { name: "Clear my data on this device" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "This browser is fresh" })).toBeVisible();
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("hp:")));
  expect(left).toEqual([]);
});

test("dashboard can switch to any company, re-using the last resume", async ({ page }) => {
  await page.goto("/analyze?company=tcs");
  await page.getByRole("button", { name: "Use demo resume" }).click();
  await page.getByRole("button", { name: /Find my gaps/ }).click();
  await expect(page.getByRole("heading", { name: "Your TCS prep" })).toBeVisible();
  await page.getByLabel("Switch company").selectOption("amazon");
  await expect(page.getByRole("heading", { name: "Your Amazon prep" })).toBeVisible();
  await page.getByLabel("Switch company").selectOption("tcs");
  await expect(page.getByRole("heading", { name: "Your TCS prep" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Your TCS prep" })).toBeVisible();
});

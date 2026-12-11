import { expect, test, type Page } from "@playwright/test";
import { DEMO_RESUME } from "../lib/demo";

async function analyzeVia(page: Page, company: string, resume = DEMO_RESUME) {
  await page.goto(`/analyze?company=${company}`);
  await expect(page.getByLabel("Target company")).toHaveValue(company);
  await page.getByLabel("Resume text").fill(resume);
  await page.getByRole("button", { name: /Find my gaps/ }).click();
  await expect(page).toHaveURL(`/dashboard?company=${company}`);
}

test("loading the demo does not overwrite the user's own analysis", async ({ page }) => {
  await analyzeVia(page, "zoho", "C programming, pointers, malloc, embedded systems, LeetCode, DSA, puzzles, aptitude");
  const mine = await page.getByTestId("match-score").textContent();
  await page.goto("/dashboard?demo=1");
  await expect(page.getByText(/Demo/i).first()).toBeVisible();
  await page.goto("/dashboard?company=zoho");
  await expect(page.getByTestId("match-score")).toHaveText(mine!);
});

test("re-analyzing resets sprint progress for that company", async ({ page }) => {
  await analyzeVia(page, "tcs");
  await page.getByLabel("Mark day 1 complete").check();
  await expect(page.getByText("1/30")).toBeVisible();
  await analyzeVia(page, "tcs", DEMO_RESUME + "\nAptitude and reasoning practice");
  await expect(page.getByText("0/30")).toBeVisible();
  await expect(page.getByLabel("Mark day 1 complete")).not.toBeChecked();
});

test("dashboard can switch between analyzed companies", async ({ page }) => {
  await analyzeVia(page, "tcs");
  await analyzeVia(page, "wipro");
  await page.getByLabel("Switch company").selectOption("tcs");
  await expect(page.getByRole("heading", { name: "Your TCS prep" })).toBeVisible();
  await expect(page).toHaveURL(/company=tcs/);
});

test("corrupted saved data does not crash the dashboard", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("hp:last", "zoho");
    localStorage.setItem("hp:analysis:zoho", JSON.stringify({ company: "zoho", plan: "oops" }));
    localStorage.setItem("hp:done:zoho", "not json");
  });
  await page.goto("/dashboard");
  await expect(page.getByText("No analysis yet.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("server errors show a message and re-enable the button", async ({ page }) => {
  await page.route("**/api/analyze", (r) => r.fulfill({ status: 502, contentType: "text/html", body: "<html>Bad gateway</html>" }));
  await page.goto("/analyze");
  await page.getByLabel("Resume text").fill(DEMO_RESUME);
  const go = page.getByRole("button", { name: /Find my gaps/ });
  await go.click();
  await expect(page.getByTestId("error")).toContainText(/went wrong|try again/i);
  await expect(go).toBeEnabled();
});

test("network failure on upload and mock shows an error", async ({ page }) => {
  await page.route("**/api/parse-resume", (r) => r.abort());
  await page.goto("/analyze");
  await page.getByLabel("Upload resume").setInputFiles({ name: "r.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByTestId("error")).toBeVisible();
  await page.route("**/api/mock", (r) => r.abort());
  await page.goto("/mock");
  const gen = page.getByRole("button", { name: /Get .* questions/ });
  await gen.click();
  await expect(page.getByTestId("error")).toBeVisible();
  await expect(gen).toBeEnabled();
});

test("unsupported upload type shows the server message", async ({ page }) => {
  await page.goto("/analyze");
  await page.getByLabel("Upload resume").setInputFiles({ name: "cv.docx", mimeType: "application/octet-stream", buffer: Buffer.from("PK") });
  await expect(page.getByTestId("error")).toContainText("PDF or .txt");
});

test("mock: switching company clears stale questions", async ({ page }) => {
  await page.goto("/mock?company=zoho");
  await page.getByRole("button", { name: /Get Zoho questions/ }).click();
  await expect(page.locator("ol > li").first()).toBeVisible();
  await page.getByLabel("Company").selectOption("tcs");
  await expect(page.locator("ol > li")).toHaveCount(0);
});

test("every page works on a phone-sized screen without horizontal scroll", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  for (const p of ["/", "/companies/zoho", "/analyze", "/mock", "/dashboard?demo=1"]) {
    await page.goto(p);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${p}`).toBeLessThanOrEqual(0);
  }
});

test("pages have titles and keyboard-reachable main actions", async ({ page }) => {
  await page.goto("/companies/zoho");
  await expect(page).toHaveTitle(/Zoho/);
  await page.goto("/analyze");
  await expect(page).toHaveTitle(/HirePattern/);
  await page.getByRole("button", { name: "Use demo resume" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Resume text")).toHaveValue(/Arjun/);
});

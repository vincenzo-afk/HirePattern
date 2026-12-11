import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:3123", channel: "chrome" },
  webServer: { command: "npx next start -p 3123", url: "http://localhost:3123", reuseExistingServer: true, timeout: 60_000, env: { GROQ_API_KEY: "", RATE_LIMIT_PER_MIN: "100000" } },
});

import { defineConfig } from "vitest/config";
import path from "path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
  test: { environment: "node", include: ["tests/**/*.test.ts"], env: { RATE_LIMIT_PER_MIN: "100000" }, testTimeout: 15000 },
});

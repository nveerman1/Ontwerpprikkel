import path from "node:path";
import { defineConfig } from "vitest/config";

// Point the alias at a git archive to measure the previous generator with the same driver.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(process.env.BASELINE_SRC || "src") } },
  test: {
    environment: "node",
    include: ["scripts/simulation.ts"],
    testTimeout: 120000,
  },
});

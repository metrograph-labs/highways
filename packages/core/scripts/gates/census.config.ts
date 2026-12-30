// The settings of `pnpm test:census`. It starts the test files with two sizes only, and each one reads its whole set.
// A whole set can take some minutes, so the time limit of one test file does not hold here.
import { defineConfig } from "vitest/config";
import { censusFiles } from "./census-files.ts";
import { FileTimeReporter } from "./file-time.ts";

export default defineConfig({
  test: {
    include: censusFiles(),
    reporters: ["default", ...(process.env["GITHUB_ACTIONS"] === "true" ? ["github-actions" as const] : []), new FileTimeReporter({ folder: "packages/core", enforce: false, summary: process.env["GITHUB_STEP_SUMMARY"] })],
    env: { GITHUB_STEP_SUMMARY: "", CORE_CENSUS: "1" },
  },
});

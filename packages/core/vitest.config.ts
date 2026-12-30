import { defineConfig } from "vitest/config";
import { FileTimeReporter } from "./scripts/gates/file-time.ts";

export default defineConfig({
  test: {
    include: ["src/**/*.{test,spec}.{ts,tsx}", "scripts/**/*.test.ts"],
    // A list of reporters replaces the default list, so the marks on the lines of a pull request need their own entry.
    reporters: ["default", ...(process.env["GITHUB_ACTIONS"] === "true" ? ["github-actions" as const] : []), new FileTimeReporter({ enforce: process.env["CI"] !== undefined, summary: process.env["GITHUB_STEP_SUMMARY"] })],
    // A script that a test starts writes no line to the step summary of the CI job, because the made-up data of a test is not a read (NO-READ-LINE).
    env: { GITHUB_STEP_SUMMARY: "" },
  },
});

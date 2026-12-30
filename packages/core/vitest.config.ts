import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "vitest/config";
import { FileTimeReporter } from "./scripts/gates/file-time.ts";

export default defineConfig({
  test: {
    // The runner has 4 processors. Vitest keeps one free for its own process, and a fork takes longer to start than a thread.
    // A shared computer keeps the count of Vitest, because other work needs the processors there.
    pool: "threads",
    ...(process.env["CI"] === "true" ? { maxWorkers: "100%" } : {}),
    include: ["src/**/*.{test,spec}.{ts,tsx}", "scripts/**/*.test.ts"],
    // A list of reporters replaces the default list, so the marks on the lines of a pull request need their own entry.
    reporters: ["default", ...(process.env["GITHUB_ACTIONS"] === "true" ? ["github-actions" as const] : []), new FileTimeReporter({ folder: "packages/core", enforce: process.env["CI"] === "true", summary: process.env["GITHUB_STEP_SUMMARY"] })],
    // A script that a test starts writes no line to the step summary of the CI job, because the made-up data of a test is not a read (NO-READ-LINE).
    // The scripts that the tests start share one compile cache of Node, so each one does not compile the same modules again. Node checks the text of each module.
    env: { GITHUB_STEP_SUMMARY: "", NODE_COMPILE_CACHE: join(tmpdir(), "highways-core-tests") },
  },
});

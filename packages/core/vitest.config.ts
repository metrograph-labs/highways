import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { FileTimeReporter } from "./scripts/gates/file-time.ts";

const TESTS = ["src/**/*.{test,spec}.{ts,tsx}", "scripts/**/*.test.ts"];
const cwd = fileURLToPath(new URL(".", import.meta.url));

/** This function gives the test files that import `census.test-util.ts`. The mode `census` starts only these files. */
const censusFiles = (): string[] => globSync(TESTS, { cwd }).filter((file) => readFileSync(new URL(file.replaceAll("\\", "/"), import.meta.url), "utf8").includes('census.test-util.ts"')).sort();

export default defineConfig(({ mode }) => ({
  test: {
    include: mode === "census" ? censusFiles() : TESTS,
    // A list of reporters replaces the default list, so the marks on the lines of a pull request need their own entry.
    reporters: ["default", ...(process.env["GITHUB_ACTIONS"] === "true" ? ["github-actions" as const] : []), new FileTimeReporter({ enforce: process.env["CI"] !== undefined && mode !== "census", summary: process.env["GITHUB_STEP_SUMMARY"] })],
    // A script that a test starts writes no line to the step summary of the CI job, because the made-up data of a test is not a read (NO-READ-LINE).
    env: { GITHUB_STEP_SUMMARY: "", ...(mode === "census" ? { CORE_CENSUS: "1" } : {}) },
  },
}));

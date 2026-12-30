import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.{test,spec}.{ts,tsx}", "scripts/**/*.test.ts"],
    // A list of reporters replaces the default list, so the marks on the lines of a pull request need their own entry.
    // The script `test` of the package reads the JSON report, and it holds the time limit of one test file (FILE-TIME).
    reporters: ["default", ...(process.env["GITHUB_ACTIONS"] === "true" ? ["github-actions" as const] : []), ["json", { outputFile: "node_modules/.vitest/file-times.json" }]],
  },
});

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import config from "../../vitest.config.ts";
import { FILE_LIMIT_S, FileTimeReporter, fileTimeTable, overLine, readFileTimes, TABLE_ROWS, type FileTime } from "./file-time.ts";

const file = (name: string, seconds: number, cases = 2): FileTime => ({ file: name, cases, seconds });

describe("the time limit of one test file (FILE-TIME)", () => {
  it("sorts the files from the slowest one, and holds a file on the limit", () => {
    const read = readFileTimes([file("b.test.ts", 1), file("a.test.ts", 1), file("limit.test.ts", FILE_LIMIT_S), file("over.test.ts", FILE_LIMIT_S + 0.1)]);
    expect(read.files.map((f) => f.file)).toEqual(["over.test.ts", "limit.test.ts", "a.test.ts", "b.test.ts"]);
    expect(read.over.map((f) => f.file)).toEqual(["over.test.ts"]);
    expect(read.seconds).toBeCloseTo(2 * FILE_LIMIT_S + 2.1, 9);
  });

  it("shows the slowest files, and each file over the limit", () => {
    const many = Array.from({ length: TABLE_ROWS + 5 }, (_, i) => file(`f${String(i).padStart(2, "0")}.test.ts`, 100 - i, 3));
    const rows = (limit: number): string[] => fileTimeTable(readFileTimes(many, limit), limit).split("\n").filter((l) => l.includes(".test.ts"));
    expect(rows(1000)).toHaveLength(TABLE_ROWS);
    expect(rows(1)).toHaveLength(TABLE_ROWS + 5);
    expect(rows(99.5)[0]).toBe("| 100.0 | 3 | f00.test.ts (over the limit) |");
    expect(rows(99.5)[1]).toBe("| 99.0 | 3 | f01.test.ts |");
    expect(fileTimeTable(readFileTimes(many, 99.5), 99.5)).toContain("15 files with 45 cases took 1395 s of worker time. The limit of one file is 99.5 s, and 1 files are over it.");
  });

  // The reporter starts in a real run of Vitest, because Vitest sets the exit code after the reporters.
  it.each([
    { limit: 0.1, enforce: true, exit: 1 },
    { limit: 30, enforce: true, exit: 0 },
    { limit: 0.1, enforce: false, exit: 0 },
  ])("gives the exit code $exit to a green file of 0.3 seconds, with the limit $limit and enforce $enforce", ({ limit, enforce, exit }) => {
    const dir = mkdtempSync(join(tmpdir(), "file-time-"));
    try {
      const url = (path: string): string => JSON.stringify(pathToFileURL(path).href);
      const vitest = dirname(createRequire(import.meta.url).resolve("vitest/package.json"));
      const summary = join(dir, "summary.md");
      writeFileSync(join(dir, "slow.test.mjs"), `import { it } from ${url(join(vitest, "dist/index.js"))};\nit("waits", () => new Promise((done) => setTimeout(done, 300)));\n`);
      writeFileSync(
        join(dir, "vitest.config.mjs"),
        `import { FileTimeReporter } from ${url(fileURLToPath(new URL("./file-time.ts", import.meta.url)))};\nexport default { test: { include: ["*.test.mjs"], reporters: [new FileTimeReporter(${JSON.stringify({ limit, enforce, summary })})] } };\n`,
      );
      const run = spawnSync(process.execPath, [join(vitest, "vitest.mjs"), "run", "--root", dir, "--maxWorkers=1"], { encoding: "utf8", cwd: dir });
      expect(run.status, run.stdout + run.stderr).toBe(exit);
      expect(readFileSync(summary, "utf8")).toContain("slow.test.mjs");
      expect(run.stderr.includes("::error file=packages/core/slow.test.mjs::")).toBe(exit === 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it("names the three ways to a shorter time in the line of a slow file", () => {
    expect(overLine(file("src/slow.test.ts", 51.26))).toBe(
      "src/slow.test.ts took 51.3 s, and the limit of one test file is 40 s. Compute a shared input one time, take a smaller board that holds the same law, or give the whole set to the job census (src/census.test-util.ts).",
    );
  });
});

/** This function gives the test settings of the core for one mode, with or without the variable `CI`. */
function settings(mode: string, ci: string | undefined) {
  vi.stubEnv("CI", ci);
  try {
    const { test } = config({ mode, command: "serve" }) as { test: { include: string[]; env: Record<string, string>; reporters: unknown[] } };
    return test;
  } finally {
    vi.unstubAllEnvs();
  }
}

describe("the settings of the tests of the core", () => {
  it("holds the limit in the main check of CI, and not on another machine or in the census", () => {
    const enforced = (mode: string, ci: string | undefined): unknown => settings(mode, ci).reporters.filter((r) => r instanceof FileTimeReporter).map((r) => r.enforce);
    expect(enforced("test", "true")).toEqual([true]);
    expect(enforced("test", undefined)).toEqual([false]);
    expect(enforced("census", "true")).toEqual([false]);
  });

  it("gives the whole set to the census alone, and starts there only the files with a part", () => {
    const main = settings("test", "true");
    const census = settings("census", "true");
    expect(main.env["CORE_CENSUS"]).toBeUndefined();
    expect(main.include).toEqual(["src/**/*.{test,spec}.{ts,tsx}", "scripts/**/*.test.ts"]);
    expect(census.env["CORE_CENSUS"]).toBe("1");
    expect(census.include.length).toBeGreaterThan(20);
    for (const path of census.include) expect(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"), path).toMatch(/import \{[^}]*\} from "[./a-z]+\/census\.test-util\.ts"/);
    expect(census.include).toContain("scripts/verdict-records.test.ts");
  });
});

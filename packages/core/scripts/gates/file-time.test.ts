import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { censusFiles, TESTS } from "./census-files.ts";
import { FILE_LIMIT_S, fileTimeTable, overLine, readFileTimes, TABLE_ROWS, type FileTime } from "./file-time.ts";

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
    const rows = (limit: number): string[] => fileTimeTable(readFileTimes(many, limit), "packages/core", limit).split("\n").filter((l) => l.includes(".test.ts"));
    expect(rows(1000)).toHaveLength(TABLE_ROWS);
    expect(rows(1)).toHaveLength(TABLE_ROWS + 5);
    expect(rows(99.5)[0]).toBe("| 100.0 | 3 | f00.test.ts (over the limit) |");
    expect(rows(99.5)[1]).toBe("| 99.0 | 3 | f01.test.ts |");
    expect(fileTimeTable(readFileTimes(many, 99.5), "packages/site", 99.5)).toContain("15 files with 45 cases took 1395 s of worker time. The limit of one file is 99.5 s, and 1 files are over it.");
  });

  // The reporter starts in a real run of Vitest, because Vitest sets the exit code after the reporters.
  it.each([
    { limit: 0.1, enforce: true, exit: 1, place: "in a test" },
    { limit: 0.1, enforce: true, exit: 1, place: "outside its tests" },
    { limit: 30, enforce: true, exit: 0, place: "in a test" },
    { limit: 0.1, enforce: false, exit: 0, place: "in a test" },
  ])("gives the exit code $exit to a green file with 0.3 seconds $place, with the limit $limit and enforce $enforce", ({ limit, enforce, exit, place }) => {
    const dir = mkdtempSync(join(tmpdir(), "file-time-"));
    try {
      const url = (path: string): string => JSON.stringify(pathToFileURL(path).href);
      const vitest = dirname(createRequire(import.meta.url).resolve("vitest/package.json"));
      const summary = join(dir, "summary.md");
      writeFileSync(join(dir, "slow.test.mjs"), `import { it } from ${url(join(vitest, "dist/index.js"))};\nconst wait = () => new Promise((done) => setTimeout(done, 300));\n${place === "in a test" ? "it(\"waits\", wait);" : "await wait();\nit(\"is fast\", () => {});"}\n`);
      writeFileSync(
        join(dir, "vitest.config.mjs"),
        `import { FileTimeReporter } from ${url(fileURLToPath(new URL("./file-time.ts", import.meta.url)))};\nexport default { test: { include: ["*.test.mjs"], reporters: [new FileTimeReporter(${JSON.stringify({ folder: "packages/site", limit, enforce, summary })})] } };\n`,
      );
      const run = spawnSync(process.execPath, [join(vitest, "vitest.mjs"), "run", "--root", dir, "--maxWorkers=1"], { encoding: "utf8", cwd: dir });
      expect(run.status, run.stdout + run.stderr).toBe(exit);
      expect(readFileSync(summary, "utf8")).toContain("slow.test.mjs");
      expect(run.stderr.includes("::error file=packages/site/slow.test.mjs::")).toBe(exit === 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it.each([
    { seconds: 41, ci: "true", exit: 1 },
    { seconds: 40, ci: "true", exit: 0 },
    { seconds: 41, ci: "", exit: 0 },
  ])("gives the exit code $exit to a report with a file of $seconds s and CI '$ci'", ({ seconds, ci, exit }) => {
    const dir = mkdtempSync(join(tmpdir(), "file-time-"));
    try {
      const [report, summary] = [join(dir, "report.json"), join(dir, "summary.md")];
      const name = fileURLToPath(new URL("../../../site/src/slow.test.ts", import.meta.url));
      writeFileSync(report, JSON.stringify({ testResults: [{ name, startTime: 1000, endTime: 1000 + seconds * 1000, assertionResults: [{}, {}] }] }));
      const run = spawnSync(process.execPath, [fileURLToPath(new URL("./file-time.ts", import.meta.url)), "packages/site", report], { encoding: "utf8", env: { ...process.env, CI: ci, GITHUB_STEP_SUMMARY: summary } });
      expect(run.status, run.stderr).toBe(exit);
      expect(readFileSync(summary, "utf8")).toContain(`| ${seconds}.0 | 2 | src/slow.test.ts`);
      expect(run.stderr.includes("::error file=packages/site/src/slow.test.ts::")).toBe(exit === 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reads the report of the site after the tests of the site", () => {
    const { scripts } = JSON.parse(readFileSync(new URL("../../../site/package.json", import.meta.url), "utf8")) as { scripts: Record<string, string> };
    expect(scripts["test"]).toBe("vitest run && node ../core/scripts/gates/file-time.ts packages/site node_modules/.vitest/file-times.json");
  });

  it("names the three ways to a shorter time in the line of a slow file", () => {
    expect(overLine(file("src/slow.test.ts", 51.26))).toBe(
      "src/slow.test.ts took 51.3 s, and the limit of one test file is 40 s. Compute a shared input one time, take a smaller board that holds the same law, or give the whole set of a core test to the job census (packages/core/src/census.test-util.ts).",
    );
  });
});

interface Settings {
  readonly maxWorkers?: string;
  readonly include: string[];
  readonly env: Record<string, string>;
  readonly reporters: unknown[];
}

/** This function loads one config again, with or without the variable `CI`. */
async function settings(path: "../../vitest.config.ts" | "./census.config.ts", ci: string | undefined): Promise<Settings> {
  vi.stubEnv("CI", ci);
  vi.resetModules();
  try {
    const config = path === "./census.config.ts" ? await import("./census.config.ts") : await import("../../vitest.config.ts");
    return config.default.test as unknown as Settings;
  } finally {
    vi.unstubAllEnvs();
  }
}

describe("the settings of the tests of the core", () => {
  it("holds the limit in the main check of CI, and not on another machine or in the census", async () => {
    // Each load of a config has its own class, so the test reads the field and not the class.
    const enforced = async (...args: Parameters<typeof settings>): Promise<unknown[]> => (await settings(...args)).reporters.flatMap((r) => (typeof r === "object" && r !== null && "enforce" in r ? [r.enforce] : []));
    expect(await enforced("../../vitest.config.ts", "true")).toEqual([true]);
    expect(await enforced("../../vitest.config.ts", undefined)).toEqual([false]);
    expect(await enforced("./census.config.ts", "true")).toEqual([false]);
  });

  it("starts a worker for each processor of the runner, and keeps the count of Vitest on another machine", async () => {
    expect((await settings("../../vitest.config.ts", "true")).maxWorkers).toBe("100%");
    expect(await settings("../../vitest.config.ts", undefined)).not.toHaveProperty("maxWorkers");
  });

  it("gives the whole set to the census alone, and starts there only the files with a part", async () => {
    const main = await settings("../../vitest.config.ts", "true");
    const census = await settings("./census.config.ts", "true");
    expect(main.env["CORE_CENSUS"]).toBeUndefined();
    expect(main.include).toEqual(TESTS);
    expect(census.env["CORE_CENSUS"]).toBe("1");
    expect(census.include).toEqual(censusFiles());
    expect(census.include.length).toBeGreaterThan(20);
    expect(census.include).toContain("scripts/verdict-records.test.ts");
    expect(census.include).not.toContain("scripts/gates/file-time.test.ts");
  });
});

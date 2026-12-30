// The time limit of one test file of the core. `vitest.config.ts` adds the reporter to each run of the tests.
// A slow file holds one worker of the runner, so a few slow files decide the time of the main check.
// The limit is a time of the runner of CI. So a run on another machine writes the table and gives no red.
import { appendFileSync } from "node:fs";
import type { Reporter, TestModule, Vitest } from "vitest/node";

/** The most seconds of one file, on a runner of CI. */
export const FILE_LIMIT_S = 40;
/** The count of the files that the table shows. */
export const TABLE_ROWS = 10;

/** The time of one file: its imports, the code outside its tests, its hooks and its tests. */
export interface FileTime {
  readonly file: string;
  readonly cases: number;
  readonly seconds: number;
}

/** The read of one run: each file, from the slowest one, and the files over the limit. */
export interface FileTimeRead {
  readonly files: readonly FileTime[];
  readonly over: readonly FileTime[];
  readonly seconds: number;
}

/** This function sorts the files from the slowest one, and finds the files over the limit. */
export function readFileTimes(files: readonly FileTime[], limit: number = FILE_LIMIT_S): FileTimeRead {
  const sorted = [...files].sort((a, b) => b.seconds - a.seconds || (a.file < b.file ? -1 : 1));
  return { files: sorted, over: sorted.filter((f) => f.seconds > limit), seconds: sorted.reduce((sum, f) => sum + f.seconds, 0) };
}

/** This function gives the Markdown table of the slowest files. */
export function fileTimeTable(read: FileTimeRead, limit: number = FILE_LIMIT_S): string {
  const cases = read.files.reduce((sum, f) => sum + f.cases, 0);
  return [
    "## The time of the test files",
    "",
    `${read.files.length} files with ${cases} cases took ${read.seconds.toFixed(0)} s of worker time. The limit of one file is ${limit} s, and ${read.over.length} files are over it.`,
    "",
    "| Seconds | Cases | File |",
    "| ---: | ---: | --- |",
    ...read.files.slice(0, Math.max(TABLE_ROWS, read.over.length)).map((f) => `| ${f.seconds.toFixed(1)} | ${f.cases} | ${f.file}${f.seconds > limit ? " (over the limit)" : ""} |`),
    "",
  ].join("\n");
}

/** This function gives the line of a file over the limit, with the ways to a shorter time. */
export const overLine = (f: FileTime, limit: number = FILE_LIMIT_S): string =>
  `${f.file} took ${f.seconds.toFixed(1)} s, and the limit of one test file is ${limit} s. Compute a shared input one time, take a smaller board that holds the same law, or give the whole set to the job census (src/census.test-util.ts).`;

/** The options of the reporter. */
export interface FileTimeOptions {
  /** With true, a file over the limit fails the run. */
  readonly enforce: boolean;
  readonly limit?: number;
  /** The file of the job summary. */
  readonly summary?: string | undefined;
}

/** This function gives the seconds of one file. Vitest keeps the time of the code outside the tests apart, and that code holds the worker too. */
const secondsOf = (m: TestModule): number => {
  const { collectDuration, duration } = m.diagnostic();
  return (collectDuration + duration) / 1000;
};

/** This reporter writes the slowest test files, and it fails the run for a file over the limit. Coverage makes each test slower, so a run with coverage has no limit. */
export class FileTimeReporter implements Reporter {
  #vitest: Vitest | undefined;
  readonly #options: FileTimeOptions;
  /** With true, a file over the limit fails the run. */
  readonly enforce: boolean;

  constructor(options: FileTimeOptions) {
    this.#options = options;
    this.enforce = options.enforce;
  }

  onInit(vitest: Vitest): void {
    this.#vitest = vitest;
  }

  onTestRunEnd(modules: readonly TestModule[]): void {
    const { limit = FILE_LIMIT_S, summary } = this.#options;
    const read = readFileTimes(modules.map((m) => ({ file: m.relativeModuleId, cases: [...m.children.allTests()].length, seconds: secondsOf(m) })), limit);
    const table = fileTimeTable(read, limit);
    this.#vitest?.logger.log(`\n${table}`);
    if (summary !== undefined && summary !== "") appendFileSync(summary, `${table}\n`);
    if (!this.enforce || this.#vitest?.config.coverage.enabled === true) return;
    for (const f of read.over) this.#vitest?.logger.error(`::error file=packages/core/${f.file}::${overLine(f, limit)}`);
    if (read.over.length > 0) process.exitCode = 1;
  }
}

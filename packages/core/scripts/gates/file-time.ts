// The time limit of one test file. The `vitest.config.ts` of the core adds the reporter to each run of the tests.
// The site imports no file of the core. So its script `test` gives the JSON report of Vitest to this file: `node ../core/scripts/gates/file-time.ts packages/site <report.json>`.
// A slow file holds one worker of the runner, so a few slow files decide the time of the main check.
// The limit is a time of the runner of CI. So a run on another machine writes the table and gives no red.
import { appendFileSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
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
export function fileTimeTable(read: FileTimeRead, folder: string, limit: number = FILE_LIMIT_S): string {
  const cases = read.files.reduce((sum, f) => sum + f.cases, 0);
  return [
    `## The time of the test files of ${folder}`,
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
  `${f.file} took ${f.seconds.toFixed(1)} s, and the limit of one test file is ${limit} s. Compute a shared input one time, take a smaller board that holds the same law, or give the whole set of a core test to the job census (packages/core/src/census.test-util.ts).`;

/** The options of the reporter. */
export interface FileTimeOptions {
  /** The folder of the package from the root of the repository, for example `packages/core`. */
  readonly folder: string;
  /** With true, a file over the limit fails the run. */
  readonly enforce: boolean;
  readonly limit?: number;
  /** The file of the job summary. */
  readonly summary?: string | undefined;
}

/** Where the lines of a read go: the table, and one line for each file over the limit. */
interface Lines {
  readonly log: (line: string) => void;
  readonly error: (line: string) => void;
}

/** This function writes the table and the lines of a read. It gives true when a file over the limit fails the run. */
function settle(files: readonly FileTime[], { folder, enforce, limit = FILE_LIMIT_S, summary }: FileTimeOptions, { log, error }: Lines): boolean {
  const read = readFileTimes(files, limit);
  const table = fileTimeTable(read, folder, limit);
  log(`\n${table}`);
  if (summary !== undefined && summary !== "") appendFileSync(summary, `${table}\n`);
  if (!enforce) return false;
  for (const f of read.over) error(`::error file=${folder}/${f.file}::${overLine(f, limit)}`);
  return read.over.length > 0;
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
    const files = modules.map((m) => ({ file: m.relativeModuleId, cases: [...m.children.allTests()].length, seconds: secondsOf(m) }));
    const enforce = this.enforce && this.#vitest?.config.coverage.enabled !== true;
    const lines = { log: (line: string) => this.#vitest?.logger.log(line), error: (line: string) => this.#vitest?.logger.error(line) };
    if (settle(files, { ...this.#options, enforce }, lines)) process.exitCode = 1;
  }
}

/** The fields of the JSON report of Vitest that this file reads. */
interface JsonReport {
  readonly testResults: readonly { readonly name: string; readonly startTime: number; readonly endTime: number; readonly assertionResults: readonly unknown[] }[];
}

/** This function reads the JSON report of Vitest. The report has the time of the tests of each file, and not the time of its imports. */
export function reportFileTimes(report: JsonReport, root: string): FileTime[] {
  return report.testResults.map((r) => ({ file: relative(root, r.name), cases: r.assertionResults.length, seconds: (r.endTime - r.startTime) / 1000 }));
}

function main(): void {
  const [folder, report] = process.argv.slice(2);
  if (folder === undefined || report === undefined) {
    process.stderr.write("Usage: node scripts/gates/file-time.ts <folder of the package> <report.json>\n");
    process.exit(2);
  }
  const files = reportFileTimes(JSON.parse(readFileSync(report, "utf8")) as JsonReport, resolve(import.meta.dirname, "../../../..", folder));
  const lines = { log: (line: string) => process.stdout.write(`${line}\n`), error: (line: string) => process.stderr.write(`${line}\n`) };
  if (settle(files, { folder, enforce: process.env["CI"] === "true", summary: process.env["GITHUB_STEP_SUMMARY"] }, lines)) process.exitCode = 1;
}

if (import.meta.main) main();

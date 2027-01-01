/**
 * This script writes the record of the times of the rule solvers, `scripts/data/rule-times/record.json`.
 *
 * Usage: `node packages/core/scripts/rule-times.ts [--run <id>=<folder>]... [--tables]`.
 * `--run` adds one run of the workflow `Screen` with the module `screens/rule-times.ts` or `screens/rule-untimed.ts`. The folder holds the artifacts of the run: `gh run download <id> -D <folder>`.
 * The script keeps the reports of each run in the file `<id>.json.gz` next to the record, and it calculates the record again from all runs.
 * `--tables` prints the rows of the tables of `docs/research/CATALOG.md`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";
import { createPrinter } from "@mark1russell7/text/print";
import type { PairedReport } from "./gates/paired.ts";
import { boardTimes, REGENERATE, ruleTimes, timeTables, withRuns, type TimeRun } from "./rule-times-rows.ts";

const DIR = fileURLToPath(new URL("data/rule-times/", import.meta.url));
const printer = createPrinter({ out: process.stdout, err: process.stderr });
const { values } = parseArgs({ options: { run: { type: "string", multiple: true, default: [] }, tables: { type: "boolean", default: false } } });

/** This function reads the artifacts of one run: the paired report and the screen of each job. */
function readRun(run: number, folder: string): TimeRun {
  const files = (readdirSync(folder, { recursive: true }) as string[]).filter((f) => /^paired-job\d+\.json$/.test(basename(f))).sort();
  if (files.length === 0) throw new Error(`The folder ${folder} has no file paired-job<n>.json.`);
  const reports = files.map((f) => JSON.parse(readFileSync(join(folder, f), "utf8")) as PairedReport);
  const screens = files.map((f) =>
    readFileSync(join(folder, dirname(f), "screen.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { input: string; strategy: string; ms: number; skipped?: string; set: string; commit: string }),
  );
  const first = screens[0]![0]!;
  if (screens.flat().some((r) => r.set !== first.set || r.commit !== first.commit)) throw new Error(`The jobs of the run ${run} do not have one set and one commit.`);
  return { run, set: first.set, commit: first.commit, reports, boards: boardTimes(screens) };
}

const added = values.run.map((arg) => {
  const [id, folder] = arg.split("=");
  if (!/^\d+$/.test(id ?? "") || folder === undefined || !existsSync(folder)) throw new Error(`The value ${arg} of --run has not the form <id>=<folder>.`);
  return readRun(Number(id), folder);
});
mkdirSync(DIR, { recursive: true });
const kept = readdirSync(DIR)
  .filter((f) => f.endsWith(".json.gz"))
  .map((f) => JSON.parse(gunzipSync(readFileSync(join(DIR, f))).toString("utf8")) as TimeRun);
// The check comes before the first write. So a run that the record refuses leaves no file in the folder.
const record = ruleTimes(withRuns(kept, added));
for (const run of added) writeFileSync(join(DIR, `${run.run}.json.gz`), gzipSync(JSON.stringify(run), { level: 9 }));
writeFileSync(join(DIR, "record.json"), JSON.stringify(record, null, 1) + "\n");
printer.line(`The record has ${record.runs.length} runs. The command is \`${REGENERATE}\`.`);
if (values.tables) for (const [name, rows] of Object.entries(timeTables(record))) printer.line(`\n${name}\n${rows.join("\n")}`);

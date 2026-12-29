// The landing of one finished run of `Screen` on the committed records.
// Start from the root of the repository: `node packages/site/scripts/snapshots-land.ts <folder>`. The folder holds the artifacts of the run: `gh run download <run> -D <folder>`.
// The command writes the three records that a read changes: the verdict snapshots with their record files, the record of the route pairs, and the queue of the ideas.
// A snapshot with the same rows gets the stamp of the run. A snapshot with a row that differs is new, and `verdict-records.ts` first proves its rows from the records.
// The checks of the snapshots come before the first write. A step that fails later puts each file back. So a read that cannot land changes no file, and it gives the exit code 1.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { createPrinter } from "@mark1russell7/text/print";
import { RESULT_FILES, snapshotFiles } from "../src/results-files.ts";
import { landingPlan, landingText } from "../src/snapshots-land.ts";

const printer = createPrinter({ out: process.stdout, err: process.stderr });
const dir = process.argv[2];
if (dir === undefined) {
  printer.warn("Start: node packages/site/scripts/snapshots-land.ts <folder of the artifacts>");
  process.exit(2);
}
const core = (script: string, ...args: string[]): string => execFileSync(process.execPath, [join("packages/core/scripts", script), ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const reads = (readdirSync(dir, { recursive: true }) as string[])
  .filter((f) => basename(f) === "verdict.json")
  .sort()
  .map((name) => ({ name, text: readFileSync(join(dir, name), "utf8") }));

/** The bytes of each file before its change. A file that is new has no bytes. */
const before = new Map<string, Buffer | undefined>();
const keep = (file: string): string => {
  if (!before.has(file)) before.set(file, existsSync(file) ? readFileSync(file) : undefined);
  return file;
};

let plan: ReturnType<typeof landingPlan>;
const records = mkdtempSync(join(tmpdir(), "snapshots-land-"));
try {
  plan = landingPlan(snapshotFiles("."), reads);
  const fresh = plan.snapshots.filter((s) => s.status === "new");
  for (const s of fresh) {
    const verdict = join(dir, s.from);
    const lines = ["screen.jsonl", "screen.jsonl.gz"].map((n) => join(dirname(verdict), n)).find((f) => existsSync(f));
    if (lines === undefined) throw new Error(`${s.name}: the artifact has no screen.jsonl, so nothing proves its new rows.`);
    core("verdict-records.ts", lines, "--for", verdict, "--out", join(records, `${plan.run}-${s.name.replace(/\.json$/u, ".jsonl.gz")}`));
  }
  mkdirSync(join(RESULT_FILES.verdicts, "records"), { recursive: true });
  for (const f of readdirSync(records)) copyFileSync(join(records, f), keep(join(RESULT_FILES.verdicts, "records", f)));
  for (const s of plan.snapshots) writeFileSync(keep(join(RESULT_FILES.verdicts, s.name)), s.text);
  // The record of the route pairs is a file of the core package, so a change of it needs an empty change note.
  const claims = keep("packages/core/scripts/data/route-pairs/claims.json");
  core("route-pairs-claims.ts", claims);
  const first = before.get(claims);
  if (first === undefined || !readFileSync(claims).equals(first)) writeFileSync(keep(`.changeset/snapshots-of-run-${plan.run}.md`), "---\n---\n\nThe record of the route pairs reads the new snapshots. No published file changes.\n");
  keep(RESULT_FILES.queue);
  const queue = core("queue.ts").trimEnd();
  printer.line(landingText(plan));
  printer.line();
  printer.line(queue);
} catch (error) {
  for (const [file, bytes] of before) bytes === undefined ? rmSync(file, { force: true }) : writeFileSync(file, bytes);
  printer.warn(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  rmSync(records, { recursive: true, force: true });
}

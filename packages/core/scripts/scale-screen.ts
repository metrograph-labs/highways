// The screen times of two commits on one runner (ROUTE-SCALE):
// `node scripts/scale-screen.ts <base.jsonl,...> -- <head.jsonl,...> [-- <aa.jsonl,...>] [--json <file>] [--moved <file>]`.
// Each file is the `screen.jsonl` of one round of the router screen. The job `screen` of the workflow `Scale` runs the rounds of the commits in turn.
// The third list is the A/A arm: more rounds of the base, each in its own process. The job turns the order of the three arms in each round (MEASURE-ISOLATE).
// The script prints two parts:
// - The parity: the records of the first round of each commit must be equal, except the times, the computer and the commit.
//   A router with another record fails the script (exit code 1), unless `--moved` states the change. `gates/parity.ts` has the rules.
// - The times: a paired report `paired-time/1` in the mode `fresh`. For each router, the median `ms` of its records in each round gives one time.
//   The ratio of a router is the median time of the head over the median time of the base. The A/A ratios give the noise floor.
// The `ms` of a record is the median of the runs of `benchRun`. `--json` writes the report. The times only report.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gateLine, jobModels, writeGateLine } from "@mark1russell7/rigor-bench";
import { aaId, pairedEnv } from "./gates/paired.ts";
import { parityCases, parityOf, parityReads, parityReason, parseMoved, type ParityRecord } from "./gates/parity.ts";
import { keepRecord } from "./gates/records.ts";
import { scaleTimeText } from "./gates/scale-time.ts";
import { insideFloor, reportText, roundsReport } from "./gates/time-gate.ts";

interface ScreenRecord extends ParityRecord {
  readonly ms: number;
}

const read = (file: string): ScreenRecord[] =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l) as ScreenRecord);

const all = process.argv.slice(2);
/** This function takes an option with its value out of the arguments. */
function take(name: string): string | undefined {
  const at = all.indexOf(name);
  return at >= 0 ? all.splice(at, 2)[1] : undefined;
}
const jsonOut = take("--json");
const movedFile = take("--moved") ?? fileURLToPath(new URL("./data/scale/moved.json", import.meta.url));
// The lists of files between the separators `--`: the base, the head, and the A/A arm if the call gives it.
const groups: string[][] = [[]];
for (const a of all) {
  if (a === "--") groups.push([]);
  else groups[groups.length - 1]!.push(a);
}
if (groups.length < 2 || groups.length > 3 || groups.some((g) => g.length === 0)) {
  console.error("Usage: node scripts/scale-screen.ts <base.jsonl,...> -- <head.jsonl,...> [-- <aa.jsonl,...>] [--json <file>] [--moved <file>]");
  process.exit(2);
}
const [base, head, aa] = groups.map((g) => g.flatMap((a) => a.split(",")).map(read)) as [ScreenRecord[][], ScreenRecord[][], ScreenRecord[][] | undefined];

const parity = parityOf(base[0]!, head[0]!, aa?.[0], parseMoved(readFileSync(movedFile, "utf8")));
console.log("## The router screen of the two commits\n");
console.log(`The parity: ${parity.same} of ${parity.records} records are the same, except the times, the computer and the commit. The head has ${head[0]!.length} records, ${parity.added} of them new.\n`);
console.log("| router | records | same | parity | digest of the head |");
console.log("|---|---:|---:|---|---|");
for (const r of parity.routers) console.log(`| ${r.router} | ${r.records} | ${r.same} | ${r.outcome} | \`${r.digest}\` |`);
for (const m of parity.routers.flatMap((r) => r.moves).slice(0, 10)) console.log(`- differs: ${m.key}: ${m.path}`);
// The parity decides the check, so its line is an error and the exit code is 1 (NO-READ-LINE).
const why = parityReason(parity);
writeGateLine(gateLine(parityReads(parity), { title: "Scale, the parity of the records", enforced: true, ...(why === undefined ? {} : { reason: why }), models: jobModels([pairedEnv()]) }), { log: (l) => console.error(l) });
keepRecord("scale-parity", "Scale, the parity of the records", parityCases(parity));
if (!parity.pass) process.exitCode = 1;

// The paired report of the rounds (MEASURE-ISOLATE). Each router is one input, and its time in a round is the median of its records.
const arms = [
  { id: "base", rounds: base },
  { id: "head", rounds: head },
  ...(aa ? [{ id: aaId("base"), rounds: aa }] : []),
];
const report = roundsReport(arms, (r: ScreenRecord) => r.strategy, (r) => r.ms, pairedEnv(), "scale-screen");
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report) + "\n");
const band = report.noiseFloor;
const verdict = (ratio: number): string => (band === null ? "no noise floor" : insideFloor(ratio, band) ? "inside the noise floor" : ratio < band.p10 ? "faster" : "slower");
console.log(`\nThe times in ms: ${base.length} rounds of the base, ${head.length} rounds of the head${aa ? ` and ${aa.length} rounds of the A/A arm` : ""}, in turn on one runner.`);
console.log(`\n${reportText(report)}\n`);
console.log("| router | base | head | change | verdict |");
console.log("|---|---:|---:|---:|---|");
for (const i of report.inputs) {
  const b = i.median["base"] ?? NaN;
  const h = i.median["head"] ?? NaN;
  const r = i.ratio["head"] ?? NaN;
  console.log(`| ${i.id} | ${b.toFixed(2)} | ${h.toFixed(2)} | ${(100 * (r - 1)).toFixed(1)}% | ${verdict(r)} |`);
}
// The claim "not slower" of the shared bench home. It reports only, and its false blocks are in `CI.md`.
if (aa) console.log(`\n${scaleTimeText(report, "head").join("\n")}`);

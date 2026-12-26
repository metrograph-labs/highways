/**
 * This script writes the reads of CI runs into the budget file of the heap gate.
 * Usage: `node packages/core/scripts/heap-budgets.ts [--replace] <run>:<commit>:<file> …`. A file is the artifact `heap-gate` of the run or the log of its job `heap`.
 * Each file comes from a commit with the read of the live data. An older file has no such read, and the script refuses it.
 * With `--replace`, the new runs take the place of the old ones. Use it after a change that moves the memory of a router.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { limitsOf, MIN_RUNS, parseHeapRows, withRuns, youngHalfOf, type HeapBudgets } from "./heap-rows.ts";

const file = fileURLToPath(new URL("./data/heap/budgets.json", import.meta.url));
const args = process.argv.slice(2);
const runs = args
  .filter((a) => a !== "--replace")
  .map((a) => {
    const [run, commit, ...path] = a.split(":");
    if (!run || !commit || path.length === 0) throw new Error(`An argument has the form <run>:<commit>:<file>, not "${a}".`);
    return { run, commit, rows: parseHeapRows(readFileSync(path.join(":"), "utf8")) };
  });
if (runs.length === 0) throw new Error("The script needs one run or more: <run>:<commit>:<file>.");
const next = withRuns(JSON.parse(readFileSync(file, "utf8")) as HeapBudgets, runs, args.includes("--replace"));
// One router on each line keeps a change of one router small in a diff.
const { routers, runs: all, ...head } = next;
const lines = (rows: readonly string[]): string => rows.map((r) => `  ${r}`).join(",\n");
writeFileSync(
  file,
  `${JSON.stringify(head, null, 1).slice(0, -2)},\n "runs": [\n${lines(all.map((r) => JSON.stringify(r)))}\n ],\n "routers": {\n${lines(Object.entries(routers).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`))}\n }\n}\n`,
);
for (const [name, reads] of Object.entries(routers)) {
  const l = limitsOf(reads!, youngHalfOf(name));
  console.log(`${name}: peak live data ${l.liveMb} MB, peak RSS ${l.rssMb === null ? `no limit, spread ${(l.rssSpread * 100).toFixed(1)}%` : `${l.rssMb} MB`}, allocated ${l.allocMb} MB, from ${l.runs} runs.`);
}
if (all.length < MIN_RUNS) console.log(`The file has ${all.length} runs, and a limit needs ${MIN_RUNS}.`);

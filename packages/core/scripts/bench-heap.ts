// The heap gate of the bench (BENCH-HEAP): `node scripts/bench-heap.ts [--cells <name>,<name>] [--cap-share <share>] [--out <file>]`.
// The nightly run measures a board of 100 000 nodes. A measure that keeps too much data stops that run after 20 minutes, with no row.
// This gate runs the same cells on a board of 10 000 nodes, each cell in its own process with a heap cap. The rules are in `bench-heap-rows.ts`.
// The routers are the routers of the nightly parts of 100 000 nodes. The caps are in `data/bench-heap/cells.json`.
// The gate fails when V8 stops a process at its cap. A process that stops for another reason is a no read, and it fails the gate too.
//
// - `--cap-share <share>` multiplies each cap. The flip test of the gate uses 0.5, which is the same as a cell that needs twice its memory.
// - `--least` finds the least heap of each cell and writes it. Use it after a change that moves the memory of a cell with a good reason.
//
// One process: `node <the flags> scripts/bench-heap.ts --cell <router>:<part>` runs one cell and writes its time and its peak RSS.
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gateLine, jobModels, writeGateLine, type CaseRead, type GateRecordCase } from "@mark1russell7/rigor-bench";
import { benchRun } from "../src/bench/run.ts";
import { routeMeasures } from "../src/bench/suite.ts";
import { FIXTURES, makeFixture } from "../src/fixtures.ts";
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { asRouter, listStrategies } from "../src/strategies/model.ts";
import { CELL_NODES, cellCap, cellCase, cellFlags, cellName, judgeCell, leastCap, type CellEnd, type HeapCell } from "./bench-heap-rows.ts";
import { envOf } from "./gates/paired.ts";
import { keepRecord } from "./gates/records.ts";

const FIXTURE = "huge-clustered";
/** The time limit of one process. A process near its cap collects without end, and it can take many times longer than a clean run. */
const LIMIT_MS = 600_000;

const { values } = parseArgs({
  options: {
    cell: { type: "string" },
    cells: { type: "string" },
    "cap-share": { type: "string", default: "1" },
    least: { type: "boolean", default: false },
    out: { type: "string", default: "bench-heap.jsonl" },
  },
});

/** This function runs one cell in this process, as `runSuite` does it. */
function one(name: string): void {
  const [routerName, part] = name.split(":");
  const strategy = listStrategies(STRATEGIES, "router").find((s) => s.name === routerName);
  const spec = FIXTURES.find((f) => f.name === FIXTURE);
  if (strategy === undefined || spec === undefined || (part !== "run" && part !== "all")) throw new Error(`There is no cell "${name}".`);
  const graph = makeFixture({ ...spec, nodes: CELL_NODES });
  const t0 = performance.now();
  const { row, result } = benchRun(asRouter(strategy), FIXTURE, graph, 1);
  if (part === "all") routeMeasures(graph, result, row);
  console.log(JSON.stringify({ ms: Math.round(performance.now() - t0), rssMb: Math.round(process.resourceUsage().maxRSS / 1024) }));
}

/** This function starts the process of a cell with a heap cap. */
function start(cell: HeapCell, capMb: number): CellEnd & { readonly stdout: string } {
  const { status, signal, stdout, stderr, error } = spawnSync(process.execPath, [...cellFlags(capMb), fileURLToPath(import.meta.url), "--cell", cellName(cell)], { encoding: "utf8", maxBuffer: 2 ** 26, timeout: LIMIT_MS });
  // A process that passes the time limit ends with a signal, and the verdict is a no read.
  if (error !== undefined && (error as NodeJS.ErrnoException).code !== "ETIMEDOUT") throw error;
  return { status, signal, stdout, stderr };
}

/** This function finds the least heap of a cell. The search starts at half of the old value and at twice the old value. It moves the two caps until one fails and one passes. */
function leastOf(cell: HeapCell): number {
  const passes = (cap: number): boolean => start(cell, cap).status === 0;
  let low = Math.max(8, Math.round(cell.leastMb / 2));
  let high = cell.leastMb * 2;
  while (!passes(high)) [low, high] = [high, high * 2];
  while (low > 8 && passes(low)) [low, high] = [Math.max(8, Math.round(low / 2)), low];
  return leastCap(passes, low, high);
}

/** This function runs each cell under its cap. It writes the summary and gives the count of the breaks. */
function gate(cells: readonly HeapCell[], share: number, out: string): number {
  const env = envOf("fresh");
  const lines = [
    "### Heap gate of the bench (BENCH-HEAP)",
    "",
    `The board: \`${FIXTURE}\` with ${CELL_NODES} nodes. The computer: ${env.cpu}, ${env.cores} cores.`,
    "",
    "| Cell | Least heap (MB) | Cap (MB) | Peak RSS (MB) | ms | Result |",
    "|---|---:|---:|---:|---:|---|",
  ];
  const reads: CaseRead[] = [];
  const cases: GateRecordCase[] = [];
  const whys: string[] = [];
  for (const cell of cells) {
    const name = cellName(cell);
    const cap = Math.round(cellCap(cell) * share);
    const end = start(cell, cap);
    const verdict = judgeCell(end, cap);
    const read = verdict.outcome === "pass" ? (JSON.parse(end.stdout) as { ms: number; rssMb: number }) : undefined;
    if (verdict.outcome === "no read") console.error(end.stderr);
    reads.push({ case: name, outcome: verdict.outcome });
    cases.push(cellCase(name, verdict, cap));
    if (verdict.outcome !== "pass") whys.push(`${name}: ${verdict.why}`);
    const result = verdict.outcome === "pass" ? "pass" : `fail: ${verdict.why}`;
    appendFileSync(out, JSON.stringify({ cell: name, nodes: CELL_NODES, capMb: cap, outcome: verdict.outcome, ...read, env }) + "\n");
    lines.push(`| \`${name}\` | ${cell.leastMb} | ${cap} | ${read?.rssMb ?? ""} | ${read?.ms ?? ""} | ${result} |`);
    console.log(`bench-heap: ${name}: cap ${cap} MB, ${read === undefined ? "no row" : `peak RSS ${read.rssMb} MB, ${read.ms} ms`}, ${result}.`);
  }
  const summary = process.env["GITHUB_STEP_SUMMARY"];
  if (summary !== undefined && summary !== "") appendFileSync(summary, lines.join("\n") + "\n");
  if (reads.length > 0) writeGateLine(gateLine(reads, { title: "Heap gate of the bench", enforced: true, reason: whys.join(". "), models: jobModels([env]) }), { log: (l) => console.error(l) });
  keepRecord("bench-heap", "Heap gate of the bench", cases);
  return whys.length;
}

if (values.cell !== undefined) {
  one(values.cell);
} else {
  const all = (JSON.parse(readFileSync(new URL("./data/bench-heap/cells.json", import.meta.url), "utf8")) as { cells: HeapCell[] }).cells;
  const names = values.cells?.split(",");
  const cells = all.filter((c) => names?.includes(cellName(c)) ?? true);
  if (cells.length === 0 || (names !== undefined && cells.length !== names.length)) throw new Error(`The cells are ${all.map(cellName).join(", ")}, not "${values.cells}".`);
  const share = Number(values["cap-share"]);
  if (!(share > 0)) throw new Error(`--cap-share needs a number above 0, not "${values["cap-share"]}".`);
  if (values.least) {
    for (const cell of cells) console.log(`bench-heap: ${cellName(cell)}: the least heap is ${leastOf(cell)} MB.`);
  } else if (gate(cells, share, resolve(values.out)) > 0) {
    process.exit(1);
  }
}

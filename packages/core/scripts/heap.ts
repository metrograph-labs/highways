// The heap gate of the routers (HEAP-GATE): `node scripts/heap.ts [--budgets <file>] [--fixture <file>] [--out <file>]`.
// It routes the dense board of ROUTE-SCALE (`data/scale/route-scale-fixture.json.gz`) with each router of the budget file, each router in its own process.
// The routers are the 15 routers that the joint bench of layout-contract races. Its memory probe (L77) found that `streets` filled 4 to 5.7 GB there.
//
// The rules are in `heap-rows.ts`. Each limit is the worst of 5 or more CI runs plus their spread, with no margin factor.
// Each process has two reads: its peak RSS, and the count of the bytes that the route allocated.
// The peak depends on the time of each collection of V8, so the flags `FLAGS` fix that order. The count repeats to 0.3%, so it decides for each router.
// The gate fails when a process stops with an error, or when a read is above its limit.
// Each process also has a heap cap, so a router that grows without end stops with an error of memory.
// The peak RSS does not include the heap that V8 reserved but did not use. Thus a router can need a cap above its peak, and the cap has a floor.
// A router with no read in the budget file fails the gate as a no read. The log and the artifact hold its first read.
// The script `heap-budgets.ts` writes the reads of CI runs into the budget file.
//
// One process: `node <the flags> --max-old-space-size=<MB> scripts/heap.ts --router <name> [--fixture <file>] [--out <file>]` routes once and appends one row to `--out`.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { getHeapStatistics } from "node:v8";
import { gunzipSync } from "node:zlib";
import { gateLine, jobModels, writeGateLine, type CaseRead, type GateRecordCase } from "@mark1russell7/rigor-bench";
import { asRouter, getStrategy, highwayRouterStrategy, routePortfolio, routerStrategies, STRATEGIES, type Graph, type Result, type Strategy } from "../src/index.ts";
import { envOf, type RecordEnv } from "./gates/paired.ts";
import { keepRecord } from "./gates/records.ts";
import { capOf, FLAGS, heapCases, judgeHeap, limitsOf, MIN_RUNS, ROW_LINE, type HeapBudgets } from "./heap-rows.ts";
import { routeHash } from "./xplat.ts";

/** One row of a process. */
interface Row {
  readonly router: string;
  readonly ms: number;
  readonly rssMb: number;
  readonly heapMb: number;
  readonly usedMb: number;
  /** The bytes that the route allocated, in MB. */
  readonly allocMb: number;
  /** The route hash of `scripts/xplat.ts`. Two equal hashes before and after a change show that the change keeps the output. */
  readonly hash: string;
  /** The computer and the mode (MEASURE-ISOLATE). Each router routes in a fresh process, so the mode is `fresh`. The context has the heap cap of the process. */
  readonly env?: RecordEnv;
}

const mb = (bytes: number): number => Math.round(bytes / 2 ** 20);
const opt = (name: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/** This function routes the graph once with a router of the joint bench, with its default options. */
function route(name: string, graph: Graph): Result {
  if (name === "portfolio") return routePortfolio(graph).result;
  const registered = (routerStrategies as unknown as Readonly<Record<string, Strategy<"router", object> | undefined>>)[name];
  const strategy = registered ?? highwayRouterStrategy(getStrategy(STRATEGIES, "highway", name) as Strategy<"highway", object>);
  return asRouter(strategy).route(graph);
}

/** This function routes the fixture with one router in this process, and appends its row to `out`. */
function one(name: string, fixture: string, out: string): void {
  const bytes = readFileSync(fixture);
  const doc = JSON.parse((fixture.endsWith(".gz") ? gunzipSync(bytes) : bytes).toString("utf8")) as { graph: Graph };
  const allocated = (): number => getHeapStatistics().total_allocated_bytes;
  const before = allocated();
  const t0 = performance.now();
  const result = route(name, doc.graph);
  const ms = Math.round(performance.now() - t0);
  const allocMb = Math.round((allocated() - before) / 2 ** 18) / 4;
  // V8 can give back the heap of a peak before the route ends, so `total_heap_size` after the route can be much less than the peak. The gate reads the peak RSS.
  const heap = getHeapStatistics();
  const row: Row = { router: name, ms, rssMb: mb(process.resourceUsage().maxRSS * 1024), heapMb: mb(heap.total_heap_size), usedMb: mb(heap.used_heap_size), allocMb, hash: routeHash(result), env: envOf("fresh") };
  appendFileSync(out, JSON.stringify(row) + "\n");
}

/** This function runs each router of the budget file in its own process. It gives the rows of the summary and the count of the breaks. */
function gate(budgets: HeapBudgets, fixture: string, out: string): number {
  const count = budgets.runs.length;
  const lines = [
    "### Heap gate (HEAP-GATE)",
    "",
    `The limits come from ${count} CI runs: ${budgets.runs.map((r) => r.run).join(", ") || "none"}.${count < MIN_RUNS ? ` A limit needs ${MIN_RUNS} runs, so these limits are not final.` : ""}`,
    "",
    "| Router | Cap (MB) | Peak RSS (MB) | Limit RSS (MB) | Allocated (MB) | Limit allocated (MB) | Heap (MB) | ms | Route hash | Result |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---|---|",
  ];
  // The record names the computer, so a peak compares only with a peak of the same CPU model (MEASURE-ISOLATE).
  const env = envOf("fresh");
  const cpu = `${env.cpu}, ${env.cores} cores`;
  lines.splice(4, 0, `The computer: ${cpu}.`, "");
  let breaks = 0;
  // The read of each router, and the reason of each break, for the check line (NO-READ-LINE).
  const reads: CaseRead[] = [];
  const cases: GateRecordCase[] = [];
  const whys: string[] = [];
  for (const [name, runs] of Object.entries(budgets.routers)) {
    const cap = capOf(budgets, runs);
    const tmp = join(tmpdir(), `heap-${process.pid}-${name}.jsonl`);
    rmSync(tmp, { force: true });
    let error = "";
    try {
      execFileSync(process.execPath, [...FLAGS, `--max-old-space-size=${cap}`, here("./heap.ts"), "--router", name, "--fixture", fixture, "--out", tmp], { stdio: ["ignore", "inherit", "inherit"] });
    } catch (e) {
      error = `stopped (${(e as { status?: number }).status ?? "signal"})`;
    }
    const row = existsSync(tmp) ? (JSON.parse(readFileSync(tmp, "utf8").trim()) as Row) : undefined;
    rmSync(tmp, { force: true });
    if (row !== undefined) {
      const text = JSON.stringify({ ...row, cap });
      appendFileSync(out, text + "\n");
      // The log keeps the row, so `heap-budgets.ts` can read the log in place of the artifact.
      console.log(ROW_LINE + text);
    }
    const limits = runs === null || runs.length === 0 ? undefined : limitsOf(runs);
    const verdict = judgeHeap(runs, row, error);
    const result = verdict.outcome === "pass" ? `pass${verdict.lower ? ", and the budget file can take a lower limit" : ""}` : `fail: ${verdict.why}`;
    // A router with no read or no row is a "no read". A router with a row that breaks is a block.
    reads.push({ case: name, outcome: verdict.outcome });
    cases.push(...heapCases(name, row, limits, verdict));
    if (verdict.outcome !== "pass") {
      breaks++;
      whys.push(`${name}: ${verdict.why}, at the cap ${cap} MB`);
    }
    const rssLimit = limits === undefined ? "" : (limits.rssMb ?? `none, the spread is ${Math.round(limits.rssSpread * 100)}%`);
    lines.push(`| \`${name}\` | ${cap} | ${row?.rssMb ?? ""} | ${rssLimit} | ${row?.allocMb ?? ""} | ${limits?.allocMb ?? ""} | ${row?.heapMb ?? ""} | ${row?.ms ?? ""} | \`${row?.hash.slice(0, 16) ?? ""}\` | ${result} |`);
    console.log(`heap: ${name}: cap ${cap} MB, ${row === undefined ? "no row" : `peak RSS ${row.rssMb} MB, allocated ${row.allocMb} MB, heap ${row.heapMb} MB, ${row.ms} ms`}, ${result}.`);
  }
  const summary = process.env["GITHUB_STEP_SUMMARY"];
  // An empty name is no file, as in `writeGateLine` of `@mark1russell7/rigor-bench`.
  if (summary !== undefined && summary !== "") appendFileSync(summary, lines.join("\n") + "\n");
  // The gate decides the check, so the line is an error. One line names each break, so a red check names the routers and the reasons.
  // A budget file with no router gives no line, because the gate then has no break.
  if (reads.length > 0) writeGateLine(gateLine(reads, { title: "Heap gate", enforced: true, reason: whys.join(". "), models: jobModels([env]) }), { log: (l) => console.error(l) });
  keepRecord("heap", "Heap gate", cases);
  return breaks;
}

const fixture = resolve(opt("--fixture") ?? here("./data/scale/route-scale-fixture.json.gz"));
const out = resolve(opt("--out") ?? "heap.jsonl");
const router = opt("--router");
if (router !== undefined) {
  one(router, fixture, out);
} else {
  const budgets = JSON.parse(readFileSync(resolve(opt("--budgets") ?? here("./data/heap/budgets.json")), "utf8")) as HeapBudgets;
  const breaks = gate(budgets, fixture, out);
  if (breaks > 0) {
    console.error(`heap: ${breaks} router(s) broke the heap gate.`);
    process.exit(1);
  }
}

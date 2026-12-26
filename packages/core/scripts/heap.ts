// The heap gate of the routers (HEAP-GATE): `node scripts/heap.ts [--budgets <file>] [--fixture <file>] [--out <file>]`.
// It routes the dense board of ROUTE-SCALE (`data/scale/route-scale-fixture.json.gz`) with each router of the budget file, each router in its own processes.
// The routers are the 15 routers that the joint bench of layout-contract races. Its memory probe (L77) found that `streets` filled 4 to 5.7 GB there.
//
// The rules are in `heap-rows.ts`. Each limit is the worst of 5 or more CI runs plus their spread, with no margin factor.
// Each router has three reads: the most live data that the route held, the count of the bytes that it allocated, and its peak RSS.
// The first two do not depend on the time of a collection of V8, so they decide for each router.
// One process counts the bytes. A second process makes each collection a full one, and it reads the live data and the peak RSS.
// The live data is the used heap plus the external memory after a collection, minus the same sum before the route.
// The gate fails when a process stops with an error, or when a read is above its limit.
// Each process also has a heap cap, so a router that grows without end stops with an error of memory.
// The peak RSS does not include the heap that V8 reserved but did not use. Thus a router can need a cap above its peak, and the cap has a floor.
// A router with no read in the budget file fails the gate as a no read. The log and the artifact hold its first read.
// The script `heap-budgets.ts` writes the reads of CI runs into the budget file.
//
// One process: `node <the options of countFlags or liveFlags> scripts/heap.ts --router <name> --read <count|live> [--fixture <file>] [--out <file>]` routes once and appends one row to `--out`.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { GCProfiler, getHeapStatistics } from "node:v8";
import { gunzipSync } from "node:zlib";
import { gateLine, jobModels, writeGateLine, type CaseRead, type GateRecordCase } from "@mark1russell7/rigor-bench";
import { asRouter, getStrategy, highwayRouterStrategy, routePortfolio, routerStrategies, STRATEGIES, type Graph, type Result, type Strategy } from "../src/index.ts";
import { envOf, type RecordEnv } from "./gates/paired.ts";
import { keepRecord } from "./gates/records.ts";
import { capOf, countFlags, heapCases, judgeHeap, limitsOf, liveFlags, MIN_RUNS, peakLive, ROW_LINE, youngHalfOf, type HeapBudgets, type HeapRead, type ReadKind } from "./heap-rows.ts";
import { routeHash } from "./xplat.ts";

/** The row of the process that counts the allocated bytes. */
interface CountRow extends Pick<HeapRead, "allocMb"> {
  readonly ms: number;
  readonly heapMb: number;
  readonly usedMb: number;
  /** The route hash of `scripts/xplat.ts`. Two equal hashes before and after a change show that the change keeps the output. */
  readonly hash: string;
  /** The computer and the mode (MEASURE-ISOLATE). Each router routes in a fresh process, so the mode is `fresh`. The context has the heap cap of the process. */
  readonly env?: RecordEnv;
}

/** The row of the process that reads the live data. */
interface LiveRow extends Pick<HeapRead, "liveMb" | "rssMb"> {
  /** The time of the route with the full collections. It is longer than the time of a usual route. */
  readonly liveMs: number;
}

/** One row of a router: the reads of its two processes. */
interface Row extends CountRow, LiveRow {
  readonly router: string;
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

/** This function reads the graph of a fixture. */
function graphOf(fixture: string): Graph {
  const bytes = readFileSync(fixture);
  return (JSON.parse((fixture.endsWith(".gz") ? gunzipSync(bytes) : bytes).toString("utf8")) as { graph: Graph }).graph;
}

/** This function routes the graph one time and counts the allocated bytes. */
function countOf(name: string, graph: Graph): CountRow {
  const allocated = (): number => getHeapStatistics().total_allocated_bytes;
  const before = allocated();
  const t0 = performance.now();
  const result = route(name, graph);
  const ms = Math.round(performance.now() - t0);
  const allocMb = Math.round((allocated() - before) / 2 ** 18) / 4;
  const heap = getHeapStatistics();
  return { ms, heapMb: mb(heap.total_heap_size), usedMb: mb(heap.used_heap_size), allocMb, hash: routeHash(result), env: envOf("fresh") };
}

/** This function routes the graph one time and reads its live data after each collection. */
function liveOf(name: string, graph: Graph): LiveRow {
  const collect = globalThis.gc;
  if (collect === undefined) throw new Error("The read of the live data needs the options of liveFlags in heap-rows.ts.");
  // The modules and the graph are live before the route. Their size changes with the source, so they are not a read of a router.
  collect();
  const start = getHeapStatistics();
  const profiler = new GCProfiler();
  profiler.start();
  const t0 = performance.now();
  const result = route(name, graph);
  const liveMs = Math.round(performance.now() - t0);
  // The last collection sees the result, because the next lines read it.
  collect();
  const peak = peakLive(profiler.stop()?.statistics ?? []);
  if (result.routes.length === 0) throw new Error(`The router ${name} gave no route.`);
  return { liveMs, liveMb: Math.round(((peak - start.used_heap_size - start.external_memory) / 2 ** 20) * 10) / 10, rssMb: mb(process.resourceUsage().maxRSS * 1024) };
}

/** This function gives the text of a router with no row. The count stays in the log when only the process of the live data stopped. */
const noRow = (counted: CountRow | undefined): string => (counted === undefined ? "no row" : `no live data, allocated ${counted.allocMb} MB, route hash ${counted.hash.slice(0, 16)}`);

/** This function runs each router of the budget file in its own process. It gives the rows of the summary and the count of the breaks. */
function gate(budgets: HeapBudgets, fixture: string, out: string): number {
  const count = budgets.runs.length;
  const lines = [
    "### Heap gate (HEAP-GATE)",
    "",
    `The limits come from ${count} CI runs: ${budgets.runs.map((r) => r.run).join(", ") || "none"}.${count < MIN_RUNS ? ` A limit needs ${MIN_RUNS} runs, so these limits are not final.` : ""}`,
    "",
    "| Router | Cap (MB) | Peak live data (MB) | Limit live data (MB) | Peak RSS (MB) | Limit RSS (MB) | Allocated (MB) | Limit allocated (MB) | Heap (MB) | ms | Route hash | Result |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|",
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
    let error = "";
    const read = (kind: ReadKind, flags: readonly string[]): object | undefined => {
      rmSync(tmp, { force: true });
      try {
        execFileSync(process.execPath, [...flags, here("./heap.ts"), "--router", name, "--read", kind, "--fixture", fixture, "--out", tmp], { stdio: ["ignore", "inherit", "inherit"] });
      } catch (e) {
        error = `stopped (${(e as { status?: number }).status ?? "signal"}) in the read of the ${kind === "count" ? "allocated bytes" : "live data"}`;
      }
      const row = existsSync(tmp) ? (JSON.parse(readFileSync(tmp, "utf8").trim()) as object) : undefined;
      rmSync(tmp, { force: true });
      return row;
    };
    const counted = read("count", countFlags(cap)) as CountRow | undefined;
    // A router that stopped has a verdict, so its second process does not start.
    const live = error === "" ? (read("live", liveFlags(name, cap)) as LiveRow | undefined) : undefined;
    const row: Row | undefined = counted !== undefined && live !== undefined ? { router: name, ...counted, ...live } : undefined;
    if (row !== undefined) {
      const text = JSON.stringify({ ...row, cap });
      appendFileSync(out, text + "\n");
      // The log keeps the row, so `heap-budgets.ts` can read the log in place of the artifact.
      console.log(ROW_LINE + text);
    }
    const limits = runs === null || runs.length === 0 ? undefined : limitsOf(runs, youngHalfOf(name));
    const verdict = judgeHeap(runs, row, error, youngHalfOf(name));
    const result = verdict.outcome === "pass" ? `pass${verdict.lower ? ", and the budget file can take a lower limit" : ""}` : `fail: ${verdict.why}`;
    // A router with no read or no row is a "no read". A router with a row that breaks is a block.
    reads.push({ case: name, outcome: verdict.outcome });
    cases.push(...heapCases(name, row, limits, verdict));
    if (verdict.outcome !== "pass") {
      breaks++;
      whys.push(`${name}: ${verdict.why}, at the cap ${cap} MB`);
    }
    const rssLimit = limits === undefined ? "" : (limits.rssMb ?? `none, the spread is ${Math.round(limits.rssSpread * 100)}%`);
    lines.push(`| \`${name}\` | ${cap} | ${row?.liveMb ?? ""} | ${limits?.liveMb ?? ""} | ${row?.rssMb ?? ""} | ${rssLimit} | ${row?.allocMb ?? ""} | ${limits?.allocMb ?? ""} | ${row?.heapMb ?? ""} | ${row?.ms ?? ""} | \`${row?.hash.slice(0, 16) ?? ""}\` | ${result} |`);
    console.log(`heap: ${name}: cap ${cap} MB, ${row === undefined ? noRow(counted) : `peak live data ${row.liveMb} MB, peak RSS ${row.rssMb} MB, allocated ${row.allocMb} MB, heap ${row.heapMb} MB, ${row.ms} ms and ${row.liveMs} ms`}, ${result}.`);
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
  const kind = opt("--read");
  if (kind !== "count" && kind !== "live") throw new Error(`The option --read is count or live, not "${kind ?? ""}".`);
  appendFileSync(out, JSON.stringify((kind === "count" ? countOf : liveOf)(router, graphOf(fixture))) + "\n");
} else {
  const budgets = JSON.parse(readFileSync(resolve(opt("--budgets") ?? here("./data/heap/budgets.json")), "utf8")) as HeapBudgets;
  const breaks = gate(budgets, fixture, out);
  if (breaks > 0) {
    console.error(`heap: ${breaks} router(s) broke the heap gate.`);
    process.exit(1);
  }
}

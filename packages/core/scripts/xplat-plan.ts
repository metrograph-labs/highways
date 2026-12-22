// The plan of the same-routes check: `node scripts/xplat-plan.ts [--inputs <dir>[,<dir>...]] [--routers a,b] [--out <file.jsonl>]`.
// The workflow `Xplat` holds 4 routers. This script examines each other router on one engine, and tells which of them can join.
//
// A route can differ between two engines for 4 reasons, and each reason has a probe:
// - `sort`: a compare function that is not a total order. The probe gives `Array.prototype.sort` two other stable algorithms.
//   With a total order, each stable sort gives the same list. So a route that changes shows a compare function that depends on the engine.
// - `ulp`: a decision that reads the last bit of a Math function such as `hypot`. The probe moves each result by one unit in the last place, up or down.
//   ECMAScript lets an engine select the last bits of these functions. The engines of today give equal bits, so this probe gives a risk and not a fault.
// - `clock`: a read of `Date.now`, `performance.now` or `Math.random` during the route. The probe counts the reads.
//   A router that reads a clock gets a clock that jumps one hour at each read. A result that does not change shows that the clock decides nothing.
// - `repeat`: a state that stays between two routes. The probe routes the graph two times.
//
// The probes replace functions of the language only during one route of this script. The source of the core does not change.
// A row that is equal here is not a proof for another engine. The workflow gives that proof, and this script selects the routers that are worth its time.
import { appendFileSync, writeFileSync, realpathSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import type { Graph, Result } from "../src/index.ts";
import { exactLines, inputFiles, readInput, routeHash, routerNames, routerOf, TRACED } from "./xplat.ts";

/** A stable sort of a list. It gives a new list. */
export type StableSort = <T>(list: readonly T[], compare: (a: T, b: T) => number) => T[];

/** This function is a bottom-up merge sort. It gives the pairs in another sequence than the sort of V8. */
export const mergeUp: StableSort = (list, compare) => {
  let from = [...list];
  for (let width = 1; width < from.length; width *= 2) {
    const to: typeof from = [];
    for (let start = 0; start < from.length; start += 2 * width) {
      let i = start;
      let j = Math.min(start + width, from.length);
      const iEnd = j;
      const jEnd = Math.min(start + 2 * width, from.length);
      while (i < iEnd && j < jEnd) to.push(compare(from[i]!, from[j]!) <= 0 ? from[i++]! : from[j++]!);
      while (i < iEnd) to.push(from[i++]!);
      while (j < jEnd) to.push(from[j++]!);
    }
    from = to;
  }
  return from;
};

/** This function is an insertion sort from the last item to the first. For a list of more than 64 items, it sorts parts of 64 items and merges them. */
export const insertDown: StableSort = (list, compare) => {
  if (list.length > 64) {
    const half = list.length >> 1;
    const a = insertDown(list.slice(0, half), compare);
    const b = insertDown(list.slice(half), compare);
    const out: typeof a = [];
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) out.push(j >= b.length || (i < a.length && compare(b[j]!, a[i]!) >= 0) ? a[i++]! : b[j++]!);
    return out;
  }
  const out: (typeof list)[number][] = [];
  for (let k = list.length - 1; k >= 0; k--) {
    let at = 0;
    while (at < out.length && compare(out[at]!, list[k]!) < 0) at++;
    out.splice(at, 0, list[k]!);
  }
  return out;
};

/** The order of `Array.prototype.sort` with no compare function: the UTF-16 order of the texts. */
const byString = (a: unknown, b: unknown): number => {
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

/** This function calls `run` while each array of the program sorts with `sort`. */
export function withSort<T>(sort: StableSort, run: () => T): T {
  const proto = Array.prototype as unknown as Record<"sort" | "toSorted", unknown>;
  const { sort: engineSort, toSorted } = proto;
  type Compare = ((a: unknown, b: unknown) => number) | undefined;
  const sorted = (list: readonly unknown[], compare: Compare): unknown[] => {
    // The language puts each `undefined` at the end, and it does not give them to the compare function.
    const items = list.filter((x) => x !== undefined);
    return [...sort(items, compare ?? byString), ...Array.from({ length: list.length - items.length }, () => undefined)];
  };
  proto.sort = function (this: unknown[], compare: Compare): unknown[] {
    const out = sorted(this, compare);
    for (let i = 0; i < out.length; i++) this[i] = out[i];
    return this;
  };
  proto.toSorted = function (this: unknown[], compare: Compare): unknown[] {
    return sorted(this, compare);
  };
  try {
    return run();
  } finally {
    proto.sort = engineSort;
    proto.toSorted = toSorted;
  }
}

const F64 = new Float64Array(1);
const I64 = new BigInt64Array(F64.buffer);

/** This function gives the next number of 64 bits away from 0 (`step` 1) or toward 0 (`step` -1). It keeps 0, an integer and a number that is not finite. */
export function moveUlp(x: number, step: 1 | -1): number {
  if (!Number.isFinite(x) || Number.isInteger(x)) return x;
  F64[0] = x;
  I64[0] = I64[0]! + BigInt(step);
  return F64[0];
}

/** This function calls `run` while each Math function of `TRACED` gives a result that is one unit in the last place off. The bits of the result select the direction. */
export function withUlp<T>(run: () => T): T {
  const target = Math as unknown as Record<string, (...values: number[]) => number>;
  const original = TRACED.map((name) => [name, target[name]!] as const);
  for (const [name, fn] of original) {
    target[name] = (...values) => {
      const r = fn(...values);
      F64[0] = r;
      return moveUlp(r, (I64[0]! ^ (I64[0]! >> 7n)) & 1n ? 1 : -1);
    };
  }
  try {
    return run();
  } finally {
    for (const [name, fn] of original) target[name] = fn;
  }
}

/** This function calls `run`, and counts the reads of the clocks and of `Math.random`. With `jump`, each read of a clock is one hour later, and `Math.random` gives other numbers. */
export function countClock<T>(run: () => T, jump = false): { readonly value: T; readonly reads: number } {
  const slots = [
    [Date, "now"],
    [globalThis.performance, "now"],
    [Math, "random"],
  ] as unknown as readonly (readonly [Record<string, () => number>, string])[];
  let reads = 0;
  const undo = slots.map(([holder, key]) => {
    const own = Object.getOwnPropertyDescriptor(holder, key);
    const fn = holder[key]!;
    Object.defineProperty(holder, key, {
      configurable: true,
      writable: true,
      value: () => {
        reads++;
        if (!jump) return fn.call(holder);
        return key === "random" ? (reads * 0.37) % 1 : fn.call(holder) + reads * 3_600_000;
      },
    });
    return () => (own === undefined ? delete holder[key] : Object.defineProperty(holder, key, own));
  });
  try {
    return { value: run(), reads };
  } finally {
    for (const u of undo) u();
  }
}

/** The result of the probes of one router on one input. */
export interface PlanRow {
  readonly record: string;
  readonly router: string;
  readonly hash: string;
  /** The second route gives the same exact result. */
  readonly repeat: boolean;
  /** Each of the two other sorts gives the same exact result. */
  readonly sort: boolean;
  /** The moved Math results give the same route hash. The hash rounds to the grid of the records, so a decision changes it, or a coordinate at the edge of a grid step. */
  readonly ulp: boolean;
  /** The reads of a clock or of `Math.random`. */
  readonly clock: number;
  /** The result does not change with a clock that jumps. A router with no read has `true`. */
  readonly jump: boolean;
  /** The time of the second route. */
  readonly ms: number;
}

/** This function runs the 4 probes of a calculation. `exact` gives the full text of a result, and `hash` gives its hash on the grid of the records. */
export function probe<T>(record: string, router: string, run: () => T, exact: (value: T) => string, hash: (value: T) => string): PlanRow {
  const first = countClock(run);
  const lines = exact(first.value);
  const t0 = performance.now();
  const second = run();
  const ms = Math.round(performance.now() - t0);
  return {
    record,
    router,
    hash: hash(first.value),
    repeat: exact(second) === lines,
    sort: [mergeUp, insertDown].every((sort) => exact(withSort(sort, run)) === lines),
    ulp: hash(withUlp(run)) === hash(first.value),
    clock: first.reads,
    jump: first.reads === 0 || exact(countClock(run, true).value) === lines,
    ms,
  };
}

/** This function runs the 4 probes of a router on one graph. */
export function probeRouter(record: string, router: string, graph: Graph, route: (graph: Graph) => Result): PlanRow {
  return probe(record, router, () => route(graph), (r) => exactLines(r).join("\n"), routeHash);
}

/** The answer for one router: it can join, or the reason why it cannot. */
export interface PlanVerdict {
  readonly router: string;
  readonly rows: number;
  /** The sum of the times of one route of each input, in seconds. */
  readonly seconds: number;
  readonly join: boolean;
  readonly reasons: readonly string[];
  /** The rows where one unit in the last place changes a decision. This is a risk, and it does not keep a router out. */
  readonly ulpRows: number;
}

/** This function gives the verdict of each router from its rows, in the order of the rows. */
export function planVerdicts(rows: readonly PlanRow[]): PlanVerdict[] {
  return [...new Set(rows.map((r) => r.router))].map((router) => {
    const own = rows.filter((r) => r.router === router);
    const count = (bad: (r: PlanRow) => boolean, text: string): string[] => {
      const n = own.filter(bad).length;
      return n === 0 ? [] : [`${text} (${n} of ${own.length} rows)`];
    };
    const reasons = [
      ...count((r) => !r.jump, "a clock or a random number changes the result"),
      ...count((r) => !r.repeat, "a second route gives another result"),
      ...count((r) => !r.sort, "a compare function is not a total order, so the result depends on the sort of the engine"),
    ];
    return { router, rows: own.length, seconds: own.reduce((s, r) => s + r.ms, 0) / 1000, join: reasons.length === 0, reasons, ulpRows: own.filter((r) => !r.ulp).length };
  });
}

/** This function gives the verdicts as a Markdown table. */
export function planTable(verdicts: readonly PlanVerdict[]): string {
  const head = ["| Router | Rows | One route of each input, s | Can join | Rows with an ulp risk | Reason |", "|---|---:|---:|---|---:|---|"];
  return [...head, ...verdicts.map((v) => `| \`${v.router}\` | ${v.rows} | ${v.seconds.toFixed(2)} | ${v.join ? "yes" : "no"} | ${v.ulpRows} | ${v.reasons.join("; ")} |`)].join("\n");
}

function main(): void {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const inputs = (opt("--inputs") ?? fileURLToPath(new URL("./data/xplat", import.meta.url))).split(",");
  const out = opt("--out");
  if (out !== undefined) writeFileSync(out, "");
  const rows: PlanRow[] = [];
  const graphs = [...inputFiles(inputs)].flatMap(([name, path]) => readInput(name, path) ?? []);
  if (graphs.length === 0) throw new Error(`xplat-plan: the folders ${inputs.join(", ")} hold no input with a graph.`);
  for (const router of opt("--routers")?.split(",") ?? routerNames()) {
    for (const input of graphs) {
      const row = probeRouter(input.name, router, input.graph, routerOf(router));
      rows.push(row);
      if (out !== undefined) appendFileSync(out, JSON.stringify(row) + "\n");
      console.error(`xplat-plan: ${router}/${input.name}: repeat ${row.repeat}, sort ${row.sort}, ulp ${row.ulp}, clock ${row.clock}, jump ${row.jump}, ${row.ms} ms.`);
    }
  }
  console.log(planTable(planVerdicts(rows)));
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();

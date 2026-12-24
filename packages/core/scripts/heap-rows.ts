/**
 * This module holds the pure rules of the heap gate: the limits of each router from its CI runs, and the verdict of one read.
 *
 * - A limit is the worst of `MIN_RUNS` or more CI runs plus their spread, with no margin factor. The spread is the largest value minus the smallest value.
 * - A step is the smallest change that counts. A limit is at least one step above the worst run, because a run of a repeatable measure has a spread near 0.
 * - The peak RSS depends on the time of each collection of V8. The gate fixes that order with `FLAGS`, and a router whose peak still varies has no limit on its peak.
 * - The count of the allocated bytes does not depend on that time. So it decides for each router, and it decides alone where the peak varies.
 */
import type { GateRecordCase } from "@mark1russell7/rigor-bench";

/** The version of the budget file. */
export const BUDGETS_SCHEMA = "heap-budgets/2";
/** The least count of CI runs of a limit. */
export const MIN_RUNS = 5;
/** The largest spread of the peak RSS, as a share of the smallest peak, where the peak has a limit. */
export const MAX_SPREAD = 0.1;
/** The smallest change of the peak RSS that counts, in MB. The peak of `straight` moves by 7 MB between commits that change no router, because the modules of the source change. */
export const STEP_MB = 16;
/** The smallest change of the allocated bytes that counts, as a share. It is the floor of the sections time gate. */
export const STEP_SHARE = 0.05;
/**
 * The V8 flags of a process of the gate. One thread collects and compiles, and the seeds of the hash tables and of `Math.random` are fixed.
 * On the dense board, two processes give allocation counts that differ by 0.3% or less.
 */
export const FLAGS = ["--predictable", "--hash-seed=1", "--random-seed=1"] as const;

/** The reads of one router in one process. */
export interface HeapRead {
  readonly rssMb: number;
  /** The bytes that the route allocated, in MB. */
  readonly allocMb: number;
}

/** One CI run of the budget file. */
export interface HeapRun {
  /** The id of the CI run. */
  readonly run: string;
  readonly commit: string;
  readonly cpu: string;
}

/** The budget file. */
export interface HeapBudgets {
  readonly schema: typeof BUDGETS_SCHEMA;
  /** The runs of the reads, in the order of the reads of each router. */
  readonly runs: readonly HeapRun[];
  /** The heap cap of a process is the worst peak RSS times this number, and at least `capFloorMb`. The cap stops a process that grows without end, and it is not a limit of the gate. */
  readonly capRatio: number;
  readonly capFloorMb: number;
  /** The cap of a router with no read. */
  readonly measureCapMb: number;
  /** The reads of each router. A router with `null` has no read yet, so it fails the gate as a no read. */
  readonly routers: Readonly<Record<string, readonly HeapRead[] | null>>;
}

/** The limits of one router. */
export interface HeapLimits {
  /** The limit of the peak RSS in MB. It is `null` when the peak varies by more than `MAX_SPREAD`. */
  readonly rssMb: number | null;
  readonly allocMb: number;
  /** The spread of the peak RSS as a share of its smallest value. */
  readonly rssSpread: number;
  readonly runs: number;
}

const spreadOf = (values: readonly number[]): { readonly worst: number; readonly best: number; readonly spread: number } => {
  const worst = Math.max(...values);
  const best = Math.min(...values);
  return { worst, best, spread: worst - best };
};

/** This function gives the limits of a router from its reads. It throws for a list with no read. */
export function limitsOf(reads: readonly HeapRead[]): HeapLimits {
  if (reads.length === 0) throw new Error("A limit needs one read or more.");
  const rss = spreadOf(reads.map((r) => r.rssMb));
  const alloc = spreadOf(reads.map((r) => r.allocMb));
  const rssSpread = rss.spread / rss.best;
  return {
    rssMb: rssSpread > MAX_SPREAD ? null : Math.ceil(rss.worst + Math.max(rss.spread, STEP_MB)),
    allocMb: Math.ceil(alloc.worst + Math.max(alloc.spread, alloc.worst * STEP_SHARE)),
    rssSpread,
    runs: reads.length,
  };
}

/** This function gives the heap cap of a router in MB. */
export function capOf(budgets: HeapBudgets, reads: readonly HeapRead[] | null): number {
  if (reads === null || reads.length === 0) return budgets.measureCapMb;
  return Math.max(budgets.capFloorMb, Math.ceil(Math.max(...reads.map((r) => r.rssMb)) * budgets.capRatio));
}

/** The verdict of one router: `pass`, a value `beyond` its limit, or a `no read`. */
export interface HeapVerdict {
  readonly outcome: "pass" | "beyond" | "no read";
  /** The reason of a verdict that is not a pass. */
  readonly why?: string;
  /** This field is true when the allocation count is below the best run by more than one step. Then the budget file can take a lower limit. */
  readonly lower: boolean;
}

/** This function gives the verdict of the read of a router. `error` is the reason that its process stopped. */
export function judgeHeap(reads: readonly HeapRead[] | null, read: HeapRead | undefined, error: string): HeapVerdict {
  if (reads === null || reads.length === 0) return { outcome: "no read", why: `no read, the budget file has no measure${error === "" ? "" : `, and the run ${error}`}`, lower: false };
  if (read === undefined) return { outcome: "no read", why: error === "" ? "no row" : error, lower: false };
  if (error !== "") return { outcome: "beyond", why: error, lower: false };
  const limits = limitsOf(reads);
  const over: string[] = [];
  if (limits.rssMb !== null && read.rssMb > limits.rssMb) over.push(`the peak RSS ${read.rssMb} MB is above the limit ${limits.rssMb} MB`);
  if (read.allocMb > limits.allocMb) over.push(`the allocation count ${read.allocMb} MB is above the limit ${limits.allocMb} MB`);
  if (over.length > 0) return { outcome: "beyond", why: over.join(", and "), lower: false };
  return { outcome: "pass", lower: read.allocMb < Math.min(...reads.map((r) => r.allocMb)) * (1 - STEP_SHARE) };
}

/** One row that a process of the gate writes. The fields that this module does not read stay out of this type. */
export interface HeapRow extends HeapRead {
  readonly router: string;
  readonly env?: { readonly cpu: string };
}

/** The start of each line of the gate log that holds a row. */
export const ROW_LINE = "heap-row: ";

/** This function reads the rows of an artifact of the gate, or the rows of its log. */
export function parseHeapRows(text: string): HeapRow[] {
  return text
    .split("\n")
    .map((line) => (line.includes(ROW_LINE) ? line.slice(line.indexOf(ROW_LINE) + ROW_LINE.length) : line).trim())
    .filter((line) => line.startsWith("{") && line.endsWith("}"))
    .map((line) => JSON.parse(line) as HeapRow);
}

/** This function adds the rows of CI runs to a budget file. With `replace`, the new runs take the place of the old ones. Each run must have a row for each router, because a limit reads each run. */
export function withRuns(budgets: HeapBudgets, runs: readonly { readonly run: string; readonly commit: string; readonly rows: readonly HeapRow[] }[], replace: boolean): HeapBudgets {
  const routers: Record<string, HeapRead[]> = {};
  for (const [name, old] of Object.entries(budgets.routers)) {
    routers[name] = replace ? [] : [...(old ?? [])];
    for (const r of runs) {
      const row = r.rows.find((x) => x.router === name);
      if (row === undefined) throw new Error(`The run ${r.run} has no row for ${name}.`);
      routers[name].push({ rssMb: row.rssMb, allocMb: row.allocMb });
    }
  }
  const added = runs.map((r) => ({ run: r.run, commit: r.commit, cpu: r.rows[0]?.env?.cpu ?? "" }));
  const all = replace ? added : [...budgets.runs, ...added];
  if (new Set(all.map((r) => r.run)).size !== all.length) throw new Error("A run counts one time.");
  return { ...budgets, runs: all, routers };
}

/**
 * This function gives the cases of one router of the heap gate: its allocated bytes, and its peak RSS where the peak has a limit.
 * A verdict that is not the verdict of these two values has its own case. For example, a process can stop after its row.
 */
export function heapCases(router: string, read: HeapRead | undefined, limits: HeapLimits | undefined, verdict: HeapVerdict): GateRecordCase[] {
  if (read === undefined || limits === undefined) return [{ case: router, outcome: verdict.outcome, ...(read === undefined ? {} : { value: read.allocMb, unit: "MB" }) }];
  const one = (what: string, value: number, limit: number): GateRecordCase => ({ case: `${router}, ${what}`, outcome: value > limit ? "beyond" : "pass", value, limit, unit: "MB" });
  const cases = [one("allocated", read.allocMb, limits.allocMb), ...(limits.rssMb === null ? [] : [one("peak RSS", read.rssMb, limits.rssMb)])];
  return verdict.outcome === "pass" || cases.some((c) => c.outcome === "beyond") ? cases : [...cases, { case: `${router}, the end of its process`, outcome: verdict.outcome }];
}

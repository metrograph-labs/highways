/**
 * This module holds the pure rules of the heap gate of the bench: the cells, their heap caps, and the verdict of one process.
 *
 * - A cell is the work of the step `router` of the suite for one router and one board. The nightly run does the same work at 100 000 nodes.
 * - The gate runs a cell under a heap cap. V8 stops a process that needs more, so the verdict reads no clock and no RSS.
 * - The least heap of a cell is the smallest cap that it passes. It repeats to 5%, because the flags `FLAGS` of the heap gate fix the order of the collections.
 * - The cap is the least heap times the square root of 2. So a cell that needs twice its memory is as far above the cap as today's cell is below it.
 */
import type { GateRecordCase } from "@mark1russell7/rigor-bench";
import { FLAGS } from "./heap-rows.ts";

/** The count of nodes of the board of the gate. The board is `huge-clustered` with fewer nodes. */
export const CELL_NODES = 10_000;
/** The cap of a cell is its least heap times this number. */
export const CAP_RATIO: number = Math.SQRT2;
/** The largest young space in MB. A small young space moves live data to the old space at once, so the cap counts it. */
export const YOUNG_MB = 1;

/**
 * The part of a cell that a process runs.
 * With `run`, it runs the routes, the hard rules and the quality. With `all`, it also runs the other measures of the suite.
 * The pair count of the other measures needs the most memory, so it hides a growth of the first part. Thus the two parts have their own caps.
 */
export type CellPart = "run" | "all";

/** One cell of the gate. */
export interface HeapCell {
  readonly router: string;
  readonly part: CellPart;
  /** The least heap in MB, from `bench-heap.ts --least`. */
  readonly leastMb: number;
}

/** The name of a cell in the summary and in the options. */
export const cellName = (cell: Pick<HeapCell, "router" | "part">): string => `${cell.router}:${cell.part}`;

/** This function gives the heap cap of a cell in MB. */
export const cellCap = (cell: HeapCell): number => Math.round(cell.leastMb * CAP_RATIO);

/** This function gives the options of Node for a process with a heap cap. */
export const cellFlags = (capMb: number): string[] => [...FLAGS, `--max-old-space-size=${capMb}`, `--max-semi-space-size=${YOUNG_MB}`];

/** The end of one process. */
export interface CellEnd {
  /** The exit code. It is `null` after a signal. */
  readonly status: number | null;
  readonly signal: string | null;
  readonly stderr: string;
}

/** The verdict of one cell. */
export interface CellVerdict {
  readonly outcome: "pass" | "beyond" | "no read";
  /** The reason of a verdict that is not a pass. */
  readonly why?: string;
}

/** This function gives the verdict of the process of a cell. Only the stop of V8 at its heap limit is a memory verdict. Any other error is a no read. */
export function judgeCell(end: CellEnd, capMb: number): CellVerdict {
  if (end.status === 0) return { outcome: "pass" };
  if (/FATAL ERROR: .*(?:heap limit|heap out of memory)/.test(end.stderr)) return { outcome: "beyond", why: `it needs more heap than its cap of ${capMb} MB` };
  return { outcome: "no read", why: `it stopped (${end.status ?? end.signal ?? "no exit code"}) for another reason than its memory` };
}

/** This function gives the least cap that passes, to 5%. `low` fails and `high` passes. */
export function leastCap(passes: (capMb: number) => boolean, low: number, high: number): number {
  let [fail, pass] = [low, high];
  while (pass / fail > 1.05 && pass - fail > 1) {
    const cap = Math.min(pass - 1, Math.max(fail + 1, Math.round(Math.sqrt(fail * pass))));
    if (passes(cap)) pass = cap;
    else fail = cap;
  }
  return pass;
}

/** This function gives the case of one cell of the heap gate of the bench. V8 stops a cell at its cap, so the case has the cap and no value. */
export const cellCase = (name: string, verdict: CellVerdict, capMb: number): GateRecordCase => ({ case: name, outcome: verdict.outcome, limit: capMb, unit: "MB" });

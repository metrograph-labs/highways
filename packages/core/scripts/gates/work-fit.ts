// Gate (a) of the workflow `Search work`: the units of `src/work.ts` follow the time of `search`.
// `scripts/search-work.ts` measures the points, and this module has the fit and its verdict. It reads no clock and no file, so a stored run gives the same verdict each time.
//
// The fit goes through the origin: extra ms = slope × units. Each window of the board also has its own slope.
// The gate has two limits on a window:
// - `WINDOW_NOTE` writes a warning. A run of CI goes over it with no change of the code (24 of 38 runs, `data/gate-noise/work-fit-2026-12-22.json`).
// - `WINDOW_LIMIT` stops the merge. No run of these 38 goes over it. The largest distance of a window is 27.2%.
import type { GateRecordCase } from "@mark1russell7/rigor-bench";
import { workUnits, type WorkCounts } from "../../src/work.ts";

/** The least R² of the fit. The lowest value of the 38 runs is 0.986. */
export const FIT_R2 = 0.95;
/** The distance of the slope of a window from the slope of the fit that writes a warning. */
export const WINDOW_NOTE = 0.2;
/** The distance of the slope of a window from the slope of the fit that fails the gate. */
export const WINDOW_LIMIT = 0.4;

/** One point of the fit: the extra time and the extra counts of a window at a count of evaluations. */
export interface FitPoint {
  readonly nodes: number;
  readonly edges: number;
  readonly counts: WorkCounts;
  /** The extra time in ms. */
  readonly extra: number;
}

/** The slope of one window, and its distance `off` from the slope of the fit. */
export interface FitWindow {
  readonly nodes: number;
  readonly edges: number;
  readonly slope: number;
  readonly off: number;
}

/** The fit of the extra time against the units of a set of weights. */
export interface WorkFit {
  readonly points: number;
  readonly slope: number;
  readonly r2: number;
  readonly windows: readonly FitWindow[];
}

/** This function gives the least-squares slope through the origin. With no x above 0, the slope is 0. */
function slopeOf(xs: readonly number[], ys: readonly number[]): number {
  const xx = xs.reduce((s, x) => s + x * x, 0);
  return xx > 0 ? xs.reduce((s, x, i) => s + x * ys[i]!, 0) / xx : 0;
}

/** This function gives the fit through the origin of the extra time against the units of the weights, with the slope of each window. */
export function workFit(points: readonly FitPoint[], weights: Readonly<WorkCounts>): WorkFit {
  const xs = points.map((p) => workUnits(p.counts, weights));
  const ys = points.map((p) => p.extra);
  const slope = slopeOf(xs, ys);
  const mean = ys.reduce((s, y) => s + y, 0) / Math.max(1, ys.length);
  const ssRes = ys.reduce((s, y, i) => s + (y - slope * xs[i]!) ** 2, 0);
  const ssTot = ys.reduce((s, y) => s + (y - mean) ** 2, 0);
  const windows = [...new Set(points.map((p) => p.nodes))].map((nodes) => {
    const own = points.flatMap((p, i) => (p.nodes === nodes ? [i] : []));
    const w = slopeOf(own.map((i) => xs[i]!), own.map((i) => ys[i]!));
    return { nodes, edges: points[own[0]!]!.edges, slope: w, off: slope > 0 ? w / slope - 1 : 0 };
  });
  return { points: points.length, slope, r2: ssTot > 0 ? 1 - ssRes / ssTot : 1, windows };
}

/** This function gives one case for the R² and one for each window, in the words of `gateLine`. A fit with no point has no cases, and `gateLine` reads that as a no read. */
export function fitReads(fit: WorkFit, limit: number): { readonly case: string; readonly outcome: "pass" | "beyond" }[] {
  if (fit.points === 0) return [];
  return [
    { case: `the R² over ${fit.points} points`, outcome: fit.r2 >= FIT_R2 ? "pass" : "beyond" },
    ...fit.windows.map((w) => ({ case: `the window of ${w.nodes} boxes`, outcome: Math.abs(w.off) <= limit ? ("pass" as const) : ("beyond" as const) })),
  ];
}

/** This function tells if a fit passes at a limit on the windows. FAIL-CLOSED: a fit with no point does not pass, because its R² is 1 and it has no window. */
export function fitPasses(fit: WorkFit, limit: number = WINDOW_LIMIT): boolean {
  const reads = fitReads(fit, limit);
  return reads.length > 0 && reads.every((r) => r.outcome === "pass");
}

/** This function gives the reason of a fit that does not pass at a limit, or `undefined` for a pass. */
export function fitReason(fit: WorkFit, limit: number): string | undefined {
  if (fitPasses(fit, limit)) return undefined;
  if (fit.points === 0) return "The fit has no point";
  const off = fit.windows.filter((w) => Math.abs(w.off) > limit).map((w) => `${w.nodes} boxes ${(100 * w.off).toFixed(1)}%`);
  return `R² ${fit.r2.toFixed(4)} with the limit ${FIT_R2}${off.length === 0 ? "" : `, and the windows off the slope by more than ${100 * limit}%: ${off.join(", ")}`}`;
}

/** This function gives the cases of gate (a) of the search work at the limit that decides. The gate needs an R² of `FIT_R2` or more, so the case of the fit has 1 - R². */
export function fitCases(fit: WorkFit): GateRecordCase[] {
  return fitReads(fit, WINDOW_LIMIT).map((read, i) => {
    if (i === 0) return { ...read, case: `1 - ${read.case.slice("the ".length)}`, value: 1 - fit.r2, limit: 1 - FIT_R2, unit: "ratio" };
    return { ...read, value: Math.abs(fit.windows[i - 1]!.off), limit: WINDOW_LIMIT, unit: "ratio" };
  });
}

/** This function gives the case of gate (c) of the search work: the count of the searches with another result. No search gives no case, and a record with no case is a no read. */
export function keptCases(searches: number, bad: number): GateRecordCase[] {
  return searches === 0 ? [] : [{ case: `the kept routes of ${searches} searches`, outcome: bad > 0 ? "beyond" : "pass", value: bad, limit: 0, unit: "searches" }];
}

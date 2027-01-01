// The two modes of `reroute` in the benchmark: the time, the work and the stability of `incremental` and of `full`, after one small change of a board.
// `bench.ts` prints the table with its side tables, so the part `small` of the workflow `Bench` gives the rows each night.
// The gate is `modeProblems`. Its counts of work and its stability are the same on each computer, so `reroute-modes.test.ts` reads them on each pull request.
// Only the benchmark reads the time, because a time on a shared computer is no result.
import { median } from "@mark1russell7/rigor-statistics";
import { measureStability, type Stability } from "../src/bench/quality.ts";
import { applyChange, type SequenceChange } from "../src/bench/screen/changes-set.ts";
import { makeFixture } from "../src/fixtures.ts";
import type { Graph, GroupRule, Router } from "../src/model.ts";
import { reroute, type RerouteChange, type RerouteMode } from "../src/reroute.ts";
import { byCollection, cornersRouter, sharedRouter, trunksRouter } from "../src/routers/index.ts";
import { workCounts, workFrom } from "../src/work.ts";

/** The modes, in the order of the table. */
export const MODES: readonly RerouteMode[] = ["incremental", "full"];

/** The changes of the rows. The change `reorder` routes no edge again, so it has no row. */
export const MODE_CHANGES: readonly SequenceChange[] = ["resize", "add", "remove"];

/** One router of the rows, with its gate. */
export interface ModeRouter {
  readonly router: Router;
  /** The rule of the shared ways of the router. A router with no shared way has no rule. */
  readonly key?: GroupRule;
  /** The largest work of `incremental` over the work of `full`, over the changes of the router. */
  readonly workLimit: number;
}

/** The routers of the rows: the router with no shared way, the router with runs, and the router with bundles. */
export const MODE_ROUTERS: readonly ModeRouter[] = [
  { router: cornersRouter({ name: "corners" }), workLimit: 0.3 },
  { router: sharedRouter({ name: "shared", rule: byCollection }), key: byCollection, workLimit: 0.6 },
  { router: trunksRouter({ name: "trunks", rule: byCollection }), key: byCollection, workLimit: 0.75 },
];

/** The largest time of `incremental` over the time of `full`, over the changes of a router. The mode has no use when it is not faster. */
export const TIME_LIMIT = 1;

/** The values of one mode. */
export interface ModeValues extends Stability {
  /** The median time of the seeds, in milliseconds. It is there only when the benchmark reads the time. */
  readonly ms?: number;
  /** The corner steps and the sight tests of all seeds (`WORK`). */
  readonly work: number;
}

/** One row: one router and one change, over the seeds. */
export interface ModeRow {
  readonly router: string;
  readonly change: SequenceChange;
  /** The share of the edges that the mode `incremental` routes again, as the mean over the seeds. */
  readonly routed: number;
  readonly modes: Readonly<Record<RerouteMode, ModeValues>>;
}

/** The options of `modeRows`. */
export interface ModeRowsOptions {
  readonly routers?: readonly ModeRouter[];
  /** The number of nodes of the board. The default is 200. */
  readonly nodes?: number;
  /** The number of changes of each row, each with its own board. The default is 5. */
  readonly seeds?: number;
  /** The timed runs of each mode and seed. With 0, which is the default, the rows have no time. */
  readonly repeat?: number;
}

/** This function gives the board of a seed. Its collections give the routers their shared ways. */
const boardOf = (nodes: number, seed: number): Graph => makeFixture({ name: `collections-${nodes}`, kind: "collections", nodes, edgesPerNode: 2, seed });

const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

/** This function times the two modes in turn, with the order turned in each round. It gives the median of each mode. */
function timesOf(router: Router, change: RerouteChange, repeat: number): Record<RerouteMode, number> {
  const times: Record<RerouteMode, number[]> = { incremental: [], full: [] };
  for (let round = 0; round <= repeat; round++)
    for (const mode of round % 2 === 0 ? MODES : [...MODES].reverse()) {
      const start = performance.now();
      reroute(router, { ...change, mode });
      // The first round is the warm-up.
      if (round > 0) times[mode].push(performance.now() - start);
    }
  return { incremental: median(times.incremental), full: median(times.full) };
}

/** This function gives one row for each router and each change. */
export function modeRows({ routers = MODE_ROUTERS, nodes = 200, seeds = 5, repeat = 0 }: ModeRowsOptions = {}): ModeRow[] {
  const boards = Array.from({ length: seeds }, (_, i) => boardOf(nodes, i + 1));
  return routers.flatMap(({ router, key }) => {
    const lasts = boards.map((graph) => router.route(graph));
    return MODE_CHANGES.map((change): ModeRow => {
      const routed: number[] = [];
      const reads: Record<RerouteMode, { work: number; ms: number[]; stability: Stability[] }> = { incremental: { work: 0, ms: [], stability: [] }, full: { work: 0, ms: [], stability: [] } };
      boards.forEach((before, i) => {
        const last = lasts[i]!;
        const input: RerouteChange = { before, last, after: applyChange(before, change, i + 1), ...(key === undefined ? {} : { key }) };
        for (const mode of MODES) {
          const from = workCounts();
          const answer = reroute(router, { ...input, mode });
          const work = workFrom(from);
          reads[mode].work += work.corner + work.sight;
          reads[mode].stability.push(measureStability(last, answer.result));
          if (mode === "incremental") routed.push(answer.routed.length / Math.max(1, input.after.edges.length));
        }
        if (repeat > 0) {
          const times = timesOf(router, input, repeat);
          for (const mode of MODES) reads[mode].ms.push(times[mode]);
        }
      });
      const values = (mode: RerouteMode): ModeValues => {
        const { work, ms, stability } = reads[mode];
        return {
          ...(ms.length > 0 ? { ms: median(ms) } : {}),
          work,
          mean: mean(stability.map((s) => s.mean)),
          max: Math.max(...stability.map((s) => s.max)),
          moved: mean(stability.map((s) => s.moved)),
        };
      };
      return { router: router.name, change, routed: mean(routed), modes: { incremental: values("incremental"), full: values("full") } };
    });
  });
}

/**
 * This function gives a line for each break of the gate. An empty list passes.
 * - The work of `incremental` over the work of `full` is at most the limit of the router. When the rows have a time, its ratio is at most `TIME_LIMIT`.
 * - In each row, `incremental` moves the routes no more than `full`: the mean distance and the share of the routes that moved.
 * - Each router of `routers` has a row.
 */
export function modeProblems(rows: readonly ModeRow[], routers: readonly ModeRouter[] = MODE_ROUTERS): string[] {
  const problems: string[] = [];
  for (const { router, workLimit } of routers) {
    const mine = rows.filter((row) => row.router === router.name);
    if (mine.length === 0) problems.push(`${router.name} has no row.`);
    const ratio = (read: (values: ModeValues) => number): number => mine.reduce((sum, row) => sum + read(row.modes.incremental), 0) / mine.reduce((sum, row) => sum + read(row.modes.full), 0);
    const work = ratio((values) => values.work);
    if (work > workLimit) problems.push(`${router.name}: incremental does ${work.toFixed(3)} of the work of full, and the limit is ${workLimit}.`);
    if (mine.length > 0 && mine.every((row) => row.modes.incremental.ms !== undefined && row.modes.full.ms !== undefined)) {
      const time = ratio((values) => values.ms!);
      if (time > TIME_LIMIT) problems.push(`${router.name}: incremental takes ${time.toFixed(3)} of the time of full, and the limit is ${TIME_LIMIT}.`);
    }
    for (const { change, modes } of mine)
      for (const id of ["mean", "moved"] as const)
        if (modes.incremental[id] > modes.full[id]) problems.push(`${router.name}, ${change}: the ${id} of incremental is ${modes.incremental[id].toFixed(3)}, above ${modes.full[id].toFixed(3)} of full.`);
  }
  return problems;
}

/** This function writes the rows as a Markdown table. Each cell gives the value of `incremental` and then the value of `full`. */
export function formatModes(rows: readonly ModeRow[]): string {
  const cell = (row: ModeRow, read: (values: ModeValues) => string): string => `${read(row.modes.incremental)} / ${read(row.modes.full)}`;
  return [
    "| router | change | routed again | time ms, incremental / full | work | mean distance | largest distance | moved |",
    "|---|---|---:|---:|---:|---:|---:|---:|",
    ...rows.map((row) =>
      [
        `| ${row.router} | ${row.change} | ${(100 * row.routed).toFixed(1)}%`,
        cell(row, ({ ms }) => (ms === undefined ? "-" : ms.toFixed(2))),
        cell(row, ({ work }) => String(work)),
        cell(row, (values) => values.mean.toFixed(2)),
        cell(row, (values) => values.max.toFixed(1)),
        `${cell(row, ({ moved }) => `${(100 * moved).toFixed(1)}%`)} |`,
      ].join(" | "),
    ),
  ].join("\n");
}

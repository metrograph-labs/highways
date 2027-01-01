// The two modes of `reroute` in the benchmark: the time, the work and the stability of `incremental` and of `full`, after one small change of a board.
// `bench.ts` prints the table with its side tables, so the part `small` of the workflow `Bench` gives the rows each night.
// The gate is `modeProblems`. Its counts of work and its stability are the same on each computer, so `reroute-modes.test.ts` reads them on each pull request.
// Only the benchmark reads the time (`modeTimes`), because a time on a shared computer is no result. The bench home gives the verdict of the time.
import type { LimitVerdict } from "@mark1russell7/rigor-bench";
import { mean } from "@mark1russell7/rigor-statistics";
import { measureStability, type Stability } from "../src/bench/quality.ts";
import { applyChange, type SequenceChange } from "../src/bench/screen/changes-set.ts";
import { makeFixture } from "../src/fixtures.ts";
import type { Graph, GroupRule, Router } from "../src/model.ts";
import { reroute, type RerouteChange, type RerouteMode } from "../src/reroute.ts";
import { byCollection, cornersRouter, sharedRouter, trunksRouter } from "../src/routers/index.ts";
import { workCounts, workFrom } from "../src/work.ts";
import { limitHome } from "./gates/home-verdict.ts";
import { measureIsolated } from "./gates/paired.ts";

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
}

/** This function gives the board of a seed. Its collections give the routers their shared ways. */
const boardOf = (nodes: number, seed: number): Graph => makeFixture({ name: `collections-${nodes}`, kind: "collections", nodes, edgesPerNode: 2, seed });

/** This function gives the change of a seed for a router: the board before, its result, and the board after. */
function changeOf({ router, key }: ModeRouter, before: Graph, change: SequenceChange, seed: number, last = router.route(before)): RerouteChange {
  return { before, last, after: applyChange(before, change, seed), ...(key === undefined ? {} : { key }) };
}

/** This function gives one row for each router and each change. */
export function modeRows({ routers = MODE_ROUTERS, nodes = 200, seeds = 5 }: ModeRowsOptions = {}): ModeRow[] {
  const boards = Array.from({ length: seeds }, (_, i) => boardOf(nodes, i + 1));
  return routers.flatMap((mode) => {
    const lasts = boards.map((graph) => mode.router.route(graph));
    return MODE_CHANGES.map((change): ModeRow => {
      const inputs = boards.map((before, i) => changeOf(mode, before, change, i + 1, lasts[i]!));
      const read = (name: RerouteMode): { readonly values: ModeValues; readonly routed: number } => {
        const from = workCounts();
        const answers = inputs.map((input) => reroute(mode.router, { ...input, mode: name }));
        const work = workFrom(from);
        const stability = answers.map(({ result }, i) => measureStability(lasts[i]!, result));
        return {
          values: { work: work.corner + work.sight, mean: mean(stability.map((s) => s.mean)), max: Math.max(...stability.map((s) => s.max)), moved: mean(stability.map((s) => s.moved)) },
          routed: mean(answers.map(({ routed }, i) => routed.length / Math.max(1, inputs[i]!.after.edges.length))),
        };
      };
      const [incremental, full] = [read("incremental"), read("full")];
      return { router: mode.router.name, change, routed: incremental.routed, modes: { incremental: incremental.values, full: full.values } };
    });
  });
}

/** The time of the two modes for one router. One run makes each change of `MODE_CHANGES` on each board. */
export interface ModeTime {
  readonly router: string;
  /** The median time of one run of each mode, in milliseconds. */
  readonly ms: Readonly<Record<RerouteMode, number>>;
  /** The verdict of the claim "the time of `incremental` is at most `TIME_LIMIT` times the time of `full`", with the A/A arm of the same rounds. */
  readonly verdict: LimitVerdict;
}

/** The options of `modeTimes`. */
export interface ModeTimesOptions extends ModeRowsOptions {
  /** The timed rounds: an even number, so that each arm goes first in half of them. The default is 12. */
  readonly rounds?: number;
  /** The limit of the claim. The default is `TIME_LIMIT`. */
  readonly limit?: number;
  /** The clock. A test gives its own. */
  readonly clock?: () => number;
}

/** This function times the two modes of each router with the paired arms of the benchmark (`measureIsolated`). The default is 2 boards for each router. */
export function modeTimes({ routers = MODE_ROUTERS, nodes = 200, seeds = 2, rounds = 12, limit = TIME_LIMIT, clock }: ModeTimesOptions = {}): ModeTime[] {
  return routers.map((mode) => {
    const changes = Array.from({ length: seeds }, (_, i) => i + 1).flatMap((seed) => {
      const before = boardOf(nodes, seed);
      const last = mode.router.route(before);
      return MODE_CHANGES.map((change) => changeOf(mode, before, change, seed, last));
    });
    const run = (name: RerouteMode) => (inputs: readonly RerouteChange[]) => inputs.map((input) => reroute(mode.router, { ...input, mode: name }));
    const report = measureIsolated<readonly RerouteChange[]>({
      arms: [{ id: "full", run: run("full") }, { id: "incremental", run: run("incremental") }],
      inputs: [{ id: mode.router.name, value: changes }],
      repeats: rounds,
      mode: "process",
      ...(clock === undefined ? {} : { clock }),
    });
    const { median } = report.inputs[0]!;
    return { router: mode.router.name, ms: { incremental: median["incremental"]!, full: median["full"]! }, verdict: limitHome(report, mode.router.name, "full", "incremental", limit) };
  });
}

/** This function gives the work of `incremental` over the work of `full`, over the rows. */
const workRatio = (rows: readonly ModeRow[]): number => rows.reduce((sum, row) => sum + row.modes.incremental.work, 0) / rows.reduce((sum, row) => sum + row.modes.full.work, 0);

/**
 * This function gives a line for each break of the gate. An empty list passes.
 * - The work of `incremental` over the work of `full` is at most the limit of the router.
 * - No verdict of the time is `beyond`. A noisy run gives `cannot decide`, and that is no break: the table shows the word.
 * - In each row, `incremental` moves the routes no more than `full`: the mean distance and the share of the routes that moved.
 * - Each router of `routers` has a row.
 */
export function modeProblems(rows: readonly ModeRow[], times: readonly ModeTime[] = [], routers: readonly ModeRouter[] = MODE_ROUTERS): string[] {
  const problems = times.filter(({ verdict }) => verdict.outcome === "beyond").map(({ router, ms, verdict }) => `${router}: incremental takes ${(ms.incremental / ms.full).toFixed(3)} of the time of full, and the limit is ${verdict.limit}.`);
  for (const { router, workLimit } of routers) {
    const mine = rows.filter((row) => row.router === router.name);
    if (mine.length === 0) problems.push(`${router.name} has no row.`);
    const work = workRatio(mine);
    if (work > workLimit) problems.push(`${router.name}: incremental does ${work.toFixed(3)} of the work of full, and the limit is ${workLimit}.`);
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
    "| router | change | routed again | work, incremental / full | mean distance | largest distance | moved |",
    "|---|---|---:|---:|---:|---:|---:|",
    ...rows.map((row) =>
      [
        `| ${row.router} | ${row.change} | ${(100 * row.routed).toFixed(1)}%`,
        cell(row, ({ work }) => String(work)),
        cell(row, (values) => values.mean.toFixed(2)),
        cell(row, (values) => values.max.toFixed(1)),
        `${cell(row, ({ moved }) => `${(100 * moved).toFixed(1)}%`)} |`,
      ].join(" | "),
    ),
  ].join("\n");
}

/** This function writes the times as a Markdown table, with the word of each verdict. */
export function formatModeTimes(times: readonly ModeTime[]): string {
  return [
    "| router | incremental ms | full ms | ratio | interval with the A/A noise | at most the limit |",
    "|---|---:|---:|---:|---|---|",
    ...times.map(({ router, ms, verdict }) => {
      const range = verdict.cases.map((c) => `${c.floor.toFixed(2)} to ${c.bound.toFixed(2)}`).join(", ");
      return `| ${router} | ${ms.incremental.toFixed(1)} | ${ms.full.toFixed(1)} | ${(ms.incremental / ms.full).toFixed(2)} | ${range} | ${verdict.outcome} |`;
    }),
  ].join("\n");
}

/** This function writes the rows of the table in the README of the package: one row for each router. A test compares them with the README. */
export function readmeRows(rows: readonly ModeRow[]): string[] {
  const percent = (values: readonly number[]): string => values.map((value) => `${(100 * value).toFixed(1)}%`).join(", ");
  return [...new Set(rows.map((row) => row.router))].map((router) => {
    const mine = rows.filter((row) => row.router === router);
    return `| \`${router}\` | ${percent(mine.map((row) => row.routed))} | ${workRatio(mine).toFixed(2)} | ${percent(mine.map((row) => row.modes.incremental.moved))} | ${percent(mine.map((row) => row.modes.full.moved))} |`;
  });
}

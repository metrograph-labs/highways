/**
 * The record `seam-verdict/1`: the verdicts of the router `seams` on boards with boxes that touch, with their intervals.
 *
 * - `boards`: the routes through a box on the 10 boards `packed-grid` of `screen-v2`, for `shared`, `corners` and `seams`, and the cause of each one.
 * - `quality`: the verdict of `seams` on each measure of these boards. The gain is above 0 when `seams` is better.
 * - `families`: the verdict on the guards of the step `router` over all the families of a screen set.
 * - `nights` and `time`: the time of `seams` divided by the time of `shared` in the nightly run of the workflow `Bench`. The two routers run in turn on one computer.
 *
 * A count and a quality measure do not depend on the computer, so a test calculates them again. A time comes only from CI.
 * The field `core` of the record is the version of the counts and of the quality. Each night has its own version of the core.
 * The unit of an interval of a time is one night, because the computers of two nights can be different. The interval is on the logarithm of the ratio.
 */
import { verdict, type VerdictLabel } from "@mark1russell7/layout-contract";
import { meanInterval } from "@mark1russell7/rigor-statistics";
import { center, type Box, type Point } from "../src/geom.ts";
import { checkProperties } from "../src/bench/properties.ts";
import { inputGraph, type LayoutInput, type LayoutRecord } from "../src/bench/screen/forms.ts";
import { guardMeasure } from "../src/bench/screen/measures.ts";
import { nodeIndex, resolvePorts, splitFrames, type Graph, type Router } from "../src/model.ts";
import { placePlug } from "../src/plugs.ts";
import { WayFinder } from "../src/ways.ts";
import { familyOfRecord, GUARDS } from "./screen-verdict.ts";

/** The command that writes the record. */
export const REGENERATE = "node packages/core/scripts/seam-verdict.ts";
/** The family of the boards with boxes that touch. */
export const PACKED = "packed-grid";
/** The level of each interval and of each test is `1 - LEVEL`. */
export const LEVEL = 0.05;
/** The measures of the packed boards: the guards of the step `router`, their partners and the costs of a way on a seam. */
export const PACKED_MEASURES: readonly string[] = [
  "route.through",
  "route.crossings",
  "route.crossings.pairs",
  "route.turn.mean",
  "route.detour.median",
  "route.detour.q95",
  "route.plug-spacing.min",
  "route.bundle.ink-saved",
  "route.ink",
  "route.bundle.ambiguity",
  "route.overlap.share",
  "route.overlap.peak",
];

/**
 * The cause of a route through a box:
 *
 * - `closed-plug`: the first point out of a plug is in a different box, at each step of the margin. So the search has no start, and the route is straight.
 * - `no-way`: the two first points are free, and the corner graph has no way between them.
 * - `way`: the corner graph gave the way, so the way itself goes through a box.
 */
export type Cause = "closed-plug" | "no-way" | "way";

/** The routes through a box of one router on one board. */
export interface Through {
  readonly routes: number;
  /** The breaks of each other hard rule. */
  readonly otherBreaks: number;
  readonly causes: Readonly<Partial<Record<Cause, number>>>;
}

/** One board of the record. */
export interface BoardRow {
  readonly board: string;
  readonly edges: number;
  readonly routers: Readonly<Record<string, Through>>;
}

const inside = (p: Point, b: Box): boolean => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;

/** This function gives the cause of each edge of a board: what the plain corner graph with the margin 5 does with it. */
export function edgeCauses(input: Graph): Map<string, Cause> {
  const { graph } = splitFrames(resolvePorts(input));
  const byId = nodeIndex(graph);
  const ways = new WayFinder(graph.nodes, { margin: 5 });
  const out = new Map<string, Cause>();
  for (const e of graph.edges) {
    const s = byId.get(e.source.node);
    const t = byId.get(e.target.node);
    if (!s || !t) continue;
    const a = ways.out(placePlug(s, e.source, center(t.box)));
    const b = ways.out(placePlug(t, e.target, center(s.box)));
    const closed = (p: Point, own: string): boolean => graph.nodes.some((n) => n.id !== own && inside(p, n.box));
    out.set(e.id, ways.corners.path(a, b) ? "way" : closed(a, s.id) || closed(b, t.id) ? "closed-plug" : "no-way");
  }
  return out;
}

/** This function counts the routes through a box of each router on one board, with the cause of each one. A break on an edge with no known cause is an error. */
export function boardRow(input: LayoutInput, routers: readonly Router[], causes: ReadonlyMap<string, Cause> = edgeCauses(inputGraph(input))): BoardRow {
  const graph = inputGraph(input);
  const rows: Record<string, Through> = {};
  for (const router of routers) {
    const breaks = checkProperties(graph, router.route(graph), Infinity);
    const through = breaks.filter((v) => v.rule === "no-pass-through");
    const count: Partial<Record<Cause, number>> = {};
    for (const v of through) {
      const cause = causes.get(v.edge ?? "");
      if (cause === undefined) throw new Error(`The break of ${router.name} on the edge ${v.edge ?? "with no id"} of ${input.id} has no cause.`);
      count[cause] = (count[cause] ?? 0) + 1;
    }
    rows[router.name] = { routes: through.length, otherBreaks: breaks.length - through.length, causes: count };
  }
  return { board: input.id, edges: graph.edges.length, routers: rows };
}

/** One verdict of `seams` on one measure, with its interval. */
export interface QualityRow {
  readonly set: string;
  readonly base: string;
  readonly measure: string;
  readonly label: VerdictLabel;
  /** The count of the pairs of boards. */
  readonly n: number;
  /** The mean of the measure over the boards, for the base and for `seams`. */
  readonly baseMean: number;
  readonly mean: number;
  /** The mean gain of `seams`. It is above 0 when `seams` is better. */
  readonly gain: number;
  /** The low end and the high end of the bootstrap interval of 95% of the gain. */
  readonly low: number;
  readonly high: number;
  readonly p: number;
  /** The families where `seams` is not equal to the base. */
  readonly families: readonly string[];
}

/** This function rounds a number to 4 significant digits, so that a record does not hold the rounding error of a sum. */
export const round4 = (x: number): number => (x === 0 ? 0 : Number(x.toPrecision(4)));

/** This function gives the verdict of `seams` against `base` on each measure. The family is the unit, as in `screen-verdict.ts`. */
export function qualityRows(records: readonly LayoutRecord[], set: string, base: string, measures: readonly string[]): QualityRow[] {
  const pair = records.filter((r) => r.strategy === base || r.strategy === "seams");
  const meanOf = (strategy: string, measure: string): number => {
    const values = pair.filter((r) => r.strategy === strategy).flatMap((r) => r.measures[measure] ?? []);
    return round4(values.reduce((s, x) => s + x, 0) / values.length);
  };
  return measures.map((measure) => {
    const info = guardMeasure(measure);
    const v = verdict(pair, { by: "family", family: familyOfRecord, measure: { id: measure, direction: info.better }, a: base, b: "seams", tie: info.minEffect ?? 0, level: LEVEL });
    return {
      set,
      base,
      measure,
      label: v.label,
      n: v.n,
      baseMean: meanOf(base, measure),
      mean: meanOf("seams", measure),
      gain: round4(v.stratified.mean),
      low: round4(v.stratified.lo),
      high: round4(v.stratified.hi),
      p: round4(v.permutation.p),
      families: v.families.filter((f) => f.sign !== 0).map((f) => f.family),
    };
  });
}

/** The guards of the step `router`, by their names in a record. */
export const ROUTER_MEASURES: readonly string[] = GUARDS["router"]!.map((g) => g.name);

/** One paired time of a nightly run: the median time of `seams` and of `shared` on one graph. */
export interface NightTime {
  readonly fixture: string;
  readonly nodes: number;
  readonly ms: number;
  readonly baseMs: number;
}

/** One nightly run of the workflow `Bench`. */
export interface Night {
  readonly run: number;
  readonly date: string;
  readonly core: string;
  readonly cpu: string;
  readonly times: readonly NightTime[];
}

/** One row of the file `bench.json` of the branch `bench-data`, with the fields that this module reads. */
interface BenchRow {
  readonly router: string;
  readonly fixture: string;
  readonly nodes: number;
  readonly paired?: { readonly base: string; readonly ms: number; readonly baseMs: number };
  readonly env: { readonly cpu: string };
}

/** This function reads the paired times of a router from the two files of a nightly run. The default router is `seams`. A run with no paired time of the router, or with two times of one graph, is an error. */
export function nightOf(rows: readonly BenchRow[], meta: { readonly run: number; readonly date: string; readonly core: string }, router = "seams"): Night {
  const own = rows.filter((r) => r.router === router && r.paired?.base === "shared");
  if (own.length === 0) throw new Error(`The run ${meta.run} has no paired time of ${router} against shared.`);
  const graphs = own.map((r) => `${r.fixture} with ${r.nodes} boxes`);
  const twice = graphs.find((g, i) => graphs.indexOf(g) !== i);
  if (twice !== undefined) throw new Error(`The run ${meta.run} has two times of ${twice}.`);
  const cpus = [...new Set(own.map((r) => r.env.cpu))];
  const times = own.map((r) => ({ fixture: r.fixture, nodes: r.nodes, ms: round4(r.paired!.ms), baseMs: round4(r.paired!.baseMs) }));
  return { run: meta.run, date: meta.date, core: meta.core, cpu: cpus.join(", "), times };
}

/** The time of `seams` divided by the time of `shared` on one graph, over the nights. */
export interface TimeRow {
  readonly fixture: string;
  readonly nodes: number;
  /** The geometric mean of the ratios of the nights. Below 1, `seams` is faster. */
  readonly ratio: number;
  readonly low: number;
  readonly high: number;
  readonly nights: number;
  /** `faster` or `slower` only when the interval is clear of 1. */
  readonly label: "faster" | "slower" | "no verdict";
}

/** This function gives the ratio of each graph with its t interval of 95% over the nights. It needs 2 nights or more. */
export function timeRows(nights: readonly Night[]): TimeRow[] {
  const first = nights[0];
  if (first === undefined || nights.length < 2) throw new Error("An interval of a time needs 2 nights or more.");
  return first.times.map(({ fixture, nodes }) => {
    const logs = nights.map((night) => {
      const t = night.times.find((x) => x.fixture === fixture && x.nodes === nodes);
      if (t === undefined) throw new Error(`The run ${night.run} has no time of ${fixture} with ${nodes} boxes.`);
      return Math.log(t.ms / t.baseMs);
    });
    const i = meanInterval(logs, 1 - LEVEL);
    const [ratio, low, high] = [i.mean, i.low, i.high].map((x) => Number(Math.exp(x).toFixed(3))) as [number, number, number];
    return { fixture, nodes, ratio, low, high, nights: nights.length, label: high < 1 ? "faster" : low > 1 ? "slower" : "no verdict" };
  });
}

/** The record of the verdicts. */
export interface SeamVerdict {
  readonly schema: "seam-verdict/1";
  readonly core: string;
  readonly boards: readonly BoardRow[];
  readonly quality: readonly QualityRow[];
  readonly families: readonly QualityRow[];
  readonly nights: readonly Night[];
  readonly time: readonly TimeRow[];
}

/** This function gives one row of a table of times: the board, its boxes, the ratio, the interval and the verdict. */
export const timeLine = (r: TimeRow): string => `| \`${r.fixture}\` | ${r.nodes} | ${r.ratio.toFixed(2)} | ${r.low.toFixed(2)} to ${r.high.toFixed(2)} | \`${r.label}\` |`;

const cell = (x: number): string => (Math.abs(x) >= 100 ? x.toFixed(0) : String(Number(x.toPrecision(3))));
const interval = (r: QualityRow): string => `${cell(r.gain)} (${cell(r.low)} to ${cell(r.high)})`;

/** This function gives the rows of the tables of the catalog from a record. A test finds each row in the catalog. */
export function catalogRows(record: SeamVerdict): { boards: string[]; quality: string[]; families: string[]; time: string[] } {
  const sum = (name: string): number => record.boards.reduce((n, b) => n + b.routers[name]!.routes, 0);
  const edges = record.boards.reduce((n, b) => n + b.edges, 0);
  return {
    boards: [
      ...record.boards.map((b) => `| \`${b.board.split("/").at(-1)}\` | ${b.edges} | ${b.routers["corners"]!.routes} | ${b.routers["corners"]!.causes["closed-plug"] ?? 0} | ${b.routers["seams"]!.routes} | ${b.routers["seams"]!.otherBreaks} |`),
      `| Sum | ${edges} | ${sum("corners")} | ${record.boards.reduce((n, b) => n + (b.routers["corners"]!.causes["closed-plug"] ?? 0), 0)} | ${sum("seams")} | ${record.boards.reduce((n, b) => n + b.routers["seams"]!.otherBreaks, 0)} |`,
    ],
    quality: record.quality.map((r) => `| \`${r.measure}\` | ${cell(r.baseMean)} | ${cell(r.mean)} | \`${r.label}\` | ${interval(r)} | ${r.p} |`),
    families: record.families.map((r) => `| \`${r.set}\` | \`${r.base}\` | \`${r.measure}\` | \`${r.label}\` | ${interval(r)} | ${r.p} |`),
    time: record.time.map(timeLine),
  };
}

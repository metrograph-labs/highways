// The space between the links of the zoom levels but the last, for `depths` and the level strategies that move links.
// The first value is R12 over the links. The second value is the count of the links that lie on the line of the link in the other direction, so a reader sees one link.
// The third value is the count of the links that stay within a lane width of the link in the other direction. A shift that no reader sees does not lower it.
// The screen of the step `levels` has no such values, and the keep rules of RULE-060, RULE-061 and RULE-062 ask for them.
// Start: `node scripts/link-gaps.ts [--set screen-v1] [--out <file>]`. The numbers come from the boards only, so a run on each computer gives the same file.
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { MEASURE_LANE_WIDTH, routeSeparation } from "../src/bench/measures/lanes.ts";
import { SCREEN_SETS } from "../src/bench/screen/index.ts";
import { dist, nearestOnLine, type Point } from "../src/geom.ts";
import type { Graph, Level, Route } from "../src/model.ts";
import { sectionsRouter } from "../src/routers/sections.ts";
import type { Strategy } from "../src/strategies/model.ts";
import { catalogOperators } from "../src/strategies/unscreened.ts";

/** The level strategies of the table. The first one is the base. */
const STRATEGIES: Readonly<Record<string, Strategy<"levels"> | undefined>> = { depths: undefined, repel: catalogOperators.repel as unknown as Strategy<"levels">, nudge: catalogOperators.nudge as unknown as Strategy<"levels">, divided: catalogOperators.dividedLinks as unknown as Strategy<"levels"> };

/** This function gives the links of a level as routes. Each link is its own edge. */
const linkRoutes = (level: Level): Route[] => level.links.map((l, i) => ({ edge: String(i), points: l.points }));

/** This function gives the count of the links of a level that lie on the line of the link in the other direction. */
export function hiddenLinks({ links }: Level): number {
  const lines = new Set(links.map((l) => JSON.stringify([l.target, l.source, [...l.points].reverse()])));
  return links.filter((l) => lines.has(JSON.stringify([l.source, l.target, l.points]))).length;
}

/** This function gives the largest distance from a point of one line to the other line, over the points of the two lines. */
const apart = (a: readonly Point[], b: readonly Point[]): number => Math.max(...a.map((p) => dist(p, nearestOnLine(b, p))), ...b.map((p) => dist(p, nearestOnLine(a, p))));

/** This function gives the count of the links of a level near to the link in the other direction. A near link stays nearer than `width` from end to end. */
export function nearLinks({ links }: Level, width: number = MEASURE_LANE_WIDTH): number {
  const key = (source: string, target: string): string => JSON.stringify([source, target]);
  const ways = new Map(links.map((l) => [key(l.source, l.target), l.points]));
  return links.filter((l) => {
    const back = ways.get(key(l.target, l.source));
    return back !== undefined && apart(l.points, back) < width;
  }).length;
}

/** The space between the links of one board. */
export interface LinkGaps {
  /** The sum of R12 over the levels. */
  readonly separation: number;
  /** The count of the levels with two links or more. The last level does not count. */
  readonly levels: number;
  readonly links: number;
  /** The links that lie on the line of the link in the other direction. */
  readonly hidden: number;
  /** The links that stay nearer than a lane width to the link in the other direction. */
  readonly near: number;
  /** The way of each link, as text. Two strategies with the same text at an index give the same way. */
  readonly ways: readonly string[];
}

/** This function gives the space between the links of a board, over the levels but the last. */
export function linkGaps(graph: Graph, level?: Strategy<"levels">): LinkGaps {
  const { levels = [] } = sectionsRouter({ name: "sections", ...(level ? { level } : {}) }).route(graph);
  const read = levels.slice(0, -1).filter((l) => l.links.length > 1);
  const sum = (value: (l: Level) => number): number => read.reduce((n, l) => n + value(l), 0);
  return { separation: sum((l) => routeSeparation(linkRoutes(l))), levels: read.length, links: sum((l) => l.links.length), hidden: sum(hiddenLinks), near: sum((l) => nearLinks(l)), ways: read.flatMap((l) => l.links.map((k) => JSON.stringify([k.source, k.target, k.points]))) };
}

/** One row of the table: a strategy on a screen set. */
export interface LinkGapRow {
  readonly set: string;
  readonly strategy: string;
  readonly boards: number;
  readonly levels: number;
  /** The mean of R12 over the levels. Lower is better. */
  readonly separation: number;
  readonly links: number;
  /** The links that lie on the line of the link in the other direction. */
  readonly hidden: number;
  /** The links that stay nearer than a lane width to the link in the other direction. */
  readonly near: number;
  /** The links with another way than that of `depths`. */
  readonly moved: number;
  /** The boards on which the sum of R12 is lower than that of `depths`, and the boards on which it is higher. */
  readonly better: number;
  readonly worse: number;
}

/** This function gives the rows of one screen set, with `depths` first. With `names`, it gives only the rows of those strategies. */
export function linkGapRows(set: string, names: readonly string[] = Object.keys(STRATEGIES)): LinkGapRow[] {
  const families = SCREEN_SETS[set]?.families;
  if (!families) throw new Error(`the set ${set} is not one of ${Object.keys(SCREEN_SETS).join(", ")}`);
  const boards = families.flatMap((f) => Array.from({ length: f.seeds }, (_, seed) => f.make(seed)));
  const base = boards.map((b) => linkGaps(b));
  return Object.entries(STRATEGIES).filter(([strategy]) => names.includes(strategy)).map(([strategy, level]) => {
    const own = level ? boards.map((b) => linkGaps(b, level)) : base;
    const total = (key: Exclude<keyof LinkGaps, "ways">): number => own.reduce((n, r) => n + r[key], 0);
    const levels = total("levels");
    const change = own.map((r, i) => r.separation - base[i]!.separation);
    return {
      set,
      strategy,
      boards: boards.length,
      levels,
      separation: Number((total("separation") / Math.max(1, levels)).toFixed(4)),
      links: total("links"),
      hidden: total("hidden"),
      near: total("near"),
      moved: own.reduce((n, r, i) => n + r.ways.filter((w, k) => w !== base[i]!.ways[k]).length, 0),
      better: change.filter((d) => d < -1e-9).length,
      worse: change.filter((d) => d > 1e-9).length,
    };
  });
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { set: { type: "string", multiple: true }, out: { type: "string" } } });
  const rows = (values.set ?? ["screen-v1", "screen-v2", "screen-v3"]).flatMap((set) => linkGapRows(set));
  console.table(rows);
  if (values.out) writeFileSync(values.out, `${JSON.stringify(rows, null, 2)}\n`);
}

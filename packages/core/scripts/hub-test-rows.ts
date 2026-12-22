// The boards and the rows of the study of the hub test (`docs/research/HUB-TEST.md`): the ways of `sections` and `sections-tree` with `hubTest` at `line` and at `direct`.
import { median } from "@mark1russell7/rigor-statistics";
import { goesOutAndBack, measureRouteFaults } from "../src/bench/links.ts";
import { measureQuality } from "../src/bench/quality.ts";
import { HIGHWAYS_FAMILIES, highwaysRegistry } from "../src/families/index.ts";
import { dist, polylineLength } from "../src/geom.ts";
import { outerGraph, type Graph, type Result } from "../src/model.ts";
import { sectionsRouter, SECTIONS_DEFAULTS, type SectionsOptions } from "../src/routers/sections.ts";
import { WayFinder } from "../src/ways.ts";

/** The seeds of the `maze` boards. The studies of the join and of the lane room read the same boards. */
export const MAZE_SEEDS: readonly number[] = [59, 1068, 2077, 3086, 7122, 9140];
/** The largest size of `maze`. */
const LARGEST = { cols: 24, rows: 16, nodes: 60, edges: 120 };
/** The number of seeds of each other family. */
const OTHER_SEEDS = 3;

/** The two routers of the study. `sections-tree` has no hub limit, so only the test for out and back refuses a way. */
export const HUB_ROUTERS: Readonly<Record<"sections" | "sections-tree", SectionsOptions>> = Object.freeze({
  sections: { name: "sections" },
  "sections-tree": { name: "sections-tree", stretch: Infinity },
});
export type HubRouter = keyof typeof HUB_ROUTERS;

/** The read of one arm on one board. */
export interface HubRead {
  /** The routes that differ from the direct way: the routes through the hubs. */
  readonly hubRoutes: number;
  /** The shared ways with two edges or more, and the edges on one of them or more. */
  readonly ways: number;
  readonly onWays: number;
  readonly ink: number;
  readonly detour: number;
  readonly crossings: number;
  readonly through: number;
}

/** One row of the study: a board, a router, the direct ways of its edges and the two arms. */
export interface HubRow {
  readonly board: string;
  readonly router: HubRouter;
  readonly edges: number;
  /** The direct ways that are longer than the hub limit, and the direct ways that go out and back. */
  readonly directTooLong: number;
  readonly directBack: number;
  /** The median of the length of the direct way over the line between its plugs. */
  readonly directStretch: number;
  readonly line: HubRead;
  readonly direct: HubRead;
}

const keysOf = (r: Result): string[] => r.routes.map((x) => JSON.stringify(x.points));

/** This function gives the read of one arm. The list `alone` has the direct way of each route. */
function read(graph: Graph, options: SectionsOptions, alone: readonly string[]): HubRead {
  const result = sectionsRouter(options).route(graph);
  const { ink, detour, crossings } = measureQuality(graph, result);
  const runs = result.runs ?? [];
  return {
    hubRoutes: keysOf(result).filter((k, i) => k !== alone[i]).length,
    ways: runs.length,
    onWays: new Set(runs.flatMap((r) => r.edges)).size,
    ink,
    detour,
    crossings,
    through: measureRouteFaults(graph, result).through,
  };
}

/** This function gives the board of an id: `maze-default/<seed>`, `maze-largest/<seed>` or `<family>/<seed>`. */
export function hubBoard(id: string): Graph {
  const [name, seed] = id.split("/") as [string, string];
  const reg = highwaysRegistry();
  const made = name === "maze-largest" ? reg.generate("maze", Number(seed), LARGEST as never) : reg.generate(name === "maze-default" ? "maze" : name, Number(seed));
  return outerGraph(made.graph);
}

/** The ids of the boards of the study: the `maze` boards of two sizes, then each other family of highways. */
export const HUB_BOARDS: readonly string[] = [
  ...["maze-default", "maze-largest"].flatMap((size) => MAZE_SEEDS.map((s) => `${size}/${s}`)),
  ...HIGHWAYS_FAMILIES.filter((f) => f.name !== "maze").flatMap((f) => Array.from({ length: OTHER_SEEDS }, (_, s) => `${f.name}/${s}`)),
];

/** This function gives the row of one board and one router. */
export function hubRow(board: string, router: HubRouter): HubRow {
  const graph = hubBoard(board);
  const options = HUB_ROUTERS[router];
  // With one section for all the nodes, each edge goes directly.
  const { routes } = sectionsRouter({ ...options, cap: Infinity }).route(graph);
  const alone = routes.map((r) => JSON.stringify(r.points));
  const pad = SECTIONS_DEFAULTS.stretchPad * new WayFinder([]).margin;
  const ends = routes.filter((r) => r.points.length > 1).map((r) => ({ length: polylineLength(r.points), line: dist(r.points[0]!, r.points[r.points.length - 1]!) }));
  const ratios = ends.filter((e) => e.line > 0).map((e) => e.length / e.line);
  return {
    board,
    router,
    edges: routes.length,
    directTooLong: ends.filter((e) => e.length > SECTIONS_DEFAULTS.stretch * e.line + pad).length,
    directBack: routes.filter((r) => goesOutAndBack(r.points)).length,
    directStretch: ratios.length > 0 ? median(ratios) : 1,
    line: read(graph, options, alone),
    direct: read(graph, { ...options, hubTest: "direct" }, alone),
  };
}

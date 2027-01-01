// The rows of the kept ideas of wave 1 in the benchmark (BUILD-W). Each row sets the result with the idea next to the result without it, on one board.
// The ideas of a router have the bundle measures B2, B3 and B6. The idea EDA-004 is a lane rule of the gaps, so its rows have only the lanes.
// `bench.ts` prints the table with its side tables, so the part `small` of the workflow `Bench` gives the rows each night.
import { bundledShare, bundleStretch, inkSaved, mergeAngle } from "../src/bench/measures/bundles.ts";
import { checkProperties } from "../src/bench/properties.ts";
import { measureQuality } from "../src/bench/quality.ts";
import { benchTracks } from "../src/bench/room.ts";
import { CASES, packedGridBoard } from "../src/cases.ts";
import type { Graph, Route, Router } from "../src/model.ts";
import { withRepair } from "../src/repair/index.ts";
import { cornersRouter } from "../src/routers/corners.ts";
import { sharedRouter, type SharedOptions } from "../src/routers/shared.ts";

/** The measures of a row, in the order of the table. The field `down` is true when a smaller value is better. */
export const MEASURES = {
  B1: { label: "B1 ink saved", down: false },
  B2: { label: "B2 share", down: false },
  B3: { label: "B3 q95", down: true },
  B6: { label: "B6 max", down: true },
  R1: { label: "R1 crossings", down: true },
  R3: { label: "R3 bends", down: true },
  breaks: { label: "hard breaks", down: true },
  lanes: { label: "lanes", down: true },
} as const;

/** The id of a measure of `MEASURES`. */
export type MeasureId = keyof typeof MEASURES;

/** The values of one arm on one board. An arm has only the measures that it can give. */
export type Values = Partial<Record<MeasureId, number>>;

/** One kept idea: the arm with the idea, the base without it, and the measure that kept the idea. */
export interface KeptIdea {
  /** The id of the record in `docs/research/ideas/`. */
  readonly id: string;
  /** The measure that the verdict of the idea reads. */
  readonly keep: MeasureId;
  readonly base: string;
  readonly arm: string;
  /** This function gives the values of the two arms on one board. B3 compares with `direct`, the routes of `corners`. */
  readonly run: (graph: Graph, direct: readonly Route[]) => { readonly base: Values; readonly arm: Values };
}

/** One row of the table: one kept idea on one board. */
export interface KeptRow {
  readonly idea: string;
  readonly keep: MeasureId;
  readonly fixture: string;
  readonly base: string;
  readonly arm: string;
  readonly values: { readonly base: Values; readonly arm: Values };
}

const corners = cornersRouter({ name: "corners" });
const sharedAll = (options: Omit<SharedOptions, "name"> = {}): Router => sharedRouter({ name: "shared-all", ...options });

/** This function routes the board and reads the measures of the routes. */
function routeValues(router: Router, graph: Graph, direct: readonly Route[]): Values {
  const result = router.route(graph);
  const quality = measureQuality(graph, result);
  return {
    B1: inkSaved(result.routes),
    B2: bundledShare(result),
    B3: bundleStretch(result.routes, direct).q95,
    B6: mergeAngle(result.routes),
    R1: quality.crossings,
    R3: quality.bends,
    breaks: checkProperties(graph, result, 1_000_000).length,
  };
}

/** This function makes a kept idea that changes a router. */
function ofRouter(id: string, keep: MeasureId, base: readonly [string, Router], arm: readonly [string, Router]): KeptIdea {
  return { id, keep, base: base[0], arm: arm[0], run: (graph, direct) => ({ base: routeValues(base[1], graph, direct), arm: routeValues(arm[1], graph, direct) }) };
}

/** This function gives the lanes of the far view with one lane rule, on the board as it is. */
function laneValues(graph: Graph, tracks: "stack" | "left-edge"): Values {
  return { lanes: benchTracks("", graph, 4, [tracks]).find((r) => r.board === "given")!.lanes };
}

/** The kept ideas of wave 1. Each base is the base of the verdict in the record of the idea. */
export const KEPT_IDEAS: readonly KeptIdea[] = [
  ofRouter("WILD-001", "R3", ["corners", corners], ["corners, plugs side", cornersRouter({ name: "corners", plugs: "side" })]),
  {
    id: "EDA-004",
    keep: "lanes",
    base: "tracks stack",
    arm: "tracks left-edge",
    run: (graph) => ({ base: laneValues(graph, "stack"), arm: laneValues(graph, "left-edge") }),
  },
  ofRouter("RULE-046", "breaks", ["corners", corners], ["corners, repair", withRepair(corners)]),
  ofRouter("HWY-039", "B1", ["shared-all", sharedAll()], ["shared-all, passes 3", sharedAll({ passes: 3 })]),
  ofRouter("NAT-024", "B1", ["shared-all, order input", sharedAll({ order: "input" })], ["shared-all, order span", sharedAll({ order: "span" })]),
  ofRouter("NAT-035", "B6", ["shared-all", sharedAll()], ["shared-all, merge snell", sharedAll({ merge: "snell" })]),
];

/** The boards of the table: the case boards, and the packed grid with its touching boxes. */
export const KEPT_BOARDS: readonly { readonly name: string; readonly make: () => Graph }[] = [...CASES, { name: "packed-grid", make: () => packedGridBoard() }];

/** This function gives one row for each kept idea on each board. */
export function keptIdeaRows(ideas: readonly KeptIdea[] = KEPT_IDEAS, boards: typeof KEPT_BOARDS = KEPT_BOARDS): KeptRow[] {
  return boards.flatMap(({ name, make }) => {
    const graph = make();
    const direct = corners.route(graph).routes;
    return ideas.map(({ id, keep, base, arm, run }) => ({ idea: id, keep, fixture: name, base, arm, values: run(graph, direct) }));
  });
}

/** This function compares the arm with the base on the measure that kept the idea: 1 is better, 0 is equal and -1 is worse. */
export function verdictOf(row: KeptRow): -1 | 0 | 1 {
  const base = row.values.base[row.keep];
  const arm = row.values.arm[row.keep];
  if (base === undefined || arm === undefined) throw new Error(`${row.idea} has no value of ${row.keep} on ${row.fixture}.`);
  if (Math.abs(arm - base) <= 1e-9) return 0;
  return arm < base === MEASURES[row.keep].down ? 1 : -1;
}

/** This function writes the rows as a Markdown table. Each cell gives the value of the base and then the value of the arm. */
export function formatKeptIdeas(rows: readonly KeptRow[]): string {
  const ids = Object.keys(MEASURES) as MeasureId[];
  const text = (v: number | undefined): string => (v === undefined ? "-" : Number.isInteger(v) ? String(v) : v.toFixed(3));
  const cell = (row: KeptRow, id: MeasureId): string => (row.values.base[id] === undefined ? "-" : `${text(row.values.base[id])} → ${text(row.values.arm[id])}`);
  const words = { "1": "better", "0": "equal", "-1": "worse" } as const;
  return [
    `| kept idea | fixture | base | with the idea | keep measure | verdict | ${ids.map((id) => MEASURES[id].label).join(" | ")} |`,
    `|---|---|---|---|---|---|${ids.map(() => "---:|").join("")}`,
    ...rows.map((r) => `| ${[r.idea, r.fixture, r.base, r.arm, MEASURES[r.keep].label, words[`${verdictOf(r)}`], ...ids.map((id) => cell(r, id))].join(" | ")} |`),
  ].join("\n");
}

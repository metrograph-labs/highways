/**
 * The record `search-placement/1`: why the highway strategy `search` needs far more work on some placements of the same boxes and edges.
 * The lead: on placements of the packer `maxrects-cp`, `search` took a median of 10.1 times the time of the median other packer.
 * The stored board `data/scale/route-scale-fixture.json.gz` is such a placement. It has 977 of its 1000 boxes in one column at the left wall.
 *
 * Each arm changes one property of a window of that board, with the same boxes and the same count of edges.
 * The work counters of `src/work.ts` give the cost. They are deterministic, so the read needs no timed run.
 *
 * The predictions were written before the first run, and the record holds them next to the result:
 * 1. The one column drives the work: the column folded into a square needs less than a third of the work.
 * 2. Ties do not drive the work: boxes moved by up to 1 unit change the work by less than 25 %.
 * 3. The gap does not drive the work: a column with twice the pitch changes the work by less than 25 %.
 * 4. The length of the edges carries the column: with edges between near boxes, the column needs less than a third of the work.
 * 5. The pairs of edges on the drawn segments follow the work: the rank correlation over the arms is 0.9 or more.
 *    The read of the pairs is the sum over the segments of the square of their edge count.
 *
 * Prediction 5 fails on the routes of `corners`. After the first run, the module got the same sum over the routes of the start plan.
 * That read was chosen after the result, so it is a finding of this board and not a prediction.
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { spearman } from "@mark1russell7/rigor-statistics";
import { segmentKey } from "../src/bench/measures/routes.ts";
import { follow } from "../src/highways/follow.ts";
import { candidatePlan } from "../src/highways/select/index.ts";
import { SEARCH_DEFAULTS, searchRun } from "../src/highways/search/index.ts";
import type { Graph, Node, Route } from "../src/model.ts";
import { ROUTERS } from "../src/routers/index.ts";
import { workCounts, workFrom, workUnits, type WorkCounts } from "../src/work.ts";

/** The command that writes the record. */
export const REGENERATE = "node packages/core/scripts/search-placement.ts packages/core/scripts/data/search-placement/record.json";
/** The count of boxes of the window: the boxes of the stored board with the lowest y. */
export const SIZE = 250;
/** The size of the window that the test reads again. */
export const SLICE_SIZE = 60;

/** One arm: a name, the property that it changes, and its board. */
export interface PlacementArm {
  readonly name: string;
  readonly change: string;
  readonly graph: Graph;
}

/** The cost of one arm. */
export interface PlacementRow {
  readonly arm: string;
  readonly change: string;
  /** The longer side of the board over its shorter side. */
  readonly aspect: number;
  /** The units of work of `search` at its defaults, in millions, and the counters behind them. */
  readonly work: number;
  readonly counts: WorkCounts;
  /** The most routes on one drawn segment, over the first routes of `corners`. */
  readonly mostOnSegment: number;
  /** The sum over the drawn segments of the square of the count of their routes, over the first routes of `corners`. */
  readonly pairs: number;
  /** The same reads over the routes of the plan where the search starts, and the count of the points of those routes. */
  readonly start: { readonly points: number; readonly mostOnSegment: number; readonly pairs: number };
}

/** This function gives the window of the stored board: the `size` boxes with the lowest y, and the edges between them. */
export function storedWindow(size: number): Graph {
  const file = new URL("./data/scale/route-scale-fixture.json.gz", import.meta.url);
  const { graph } = JSON.parse(gunzipSync(readFileSync(file)).toString("utf8")) as { graph: Graph };
  const nodes = [...graph.nodes].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x).slice(0, size);
  const keep = new Set(nodes.map((n) => n.id));
  return { nodes, edges: graph.edges.filter((e) => keep.has(e.source.node) && keep.has(e.target.node)) };
}

/** This function places the boxes in `columns` columns of the same pitch, column by column in the order of the list. */
function inColumns(graph: Graph, columns: number, pitch: number, move: (i: number) => { x: number; y: number } = () => ({ x: 0, y: 0 })): Graph {
  const rows = Math.ceil(graph.nodes.length / columns);
  const nodes = graph.nodes.map((n, i): Node => {
    const m = move(i);
    return { ...n, box: { ...n.box, x: pitch * Math.floor(i / rows) + m.x, y: pitch * (i % rows) + m.y } };
  });
  return { ...graph, nodes };
}

/** This function gives the graph with each edge from its source to a box at most `reach` places away in the order of the list. */
function nearEdges(graph: Graph, reach: number, seed: number): Graph {
  const R = mulberry32(seed);
  const place = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const last = graph.nodes.length - 1;
  return {
    ...graph,
    edges: graph.edges.map((e) => {
      const i = place.get(e.source.node)!;
      const step = 1 + Math.floor(R() * reach);
      const j = i + step <= last && (R() < 0.5 || i - step < 0) ? i + step : Math.max(0, i - step);
      return { ...e, target: { node: graph.nodes[j === i ? (i === 0 ? 1 : i - 1) : j]!.id } };
    }),
  };
}

/** This function gives the arms of the read on a window of `size` boxes. */
export function placementArms(size: number): PlacementArm[] {
  const stored = storedWindow(size);
  const PITCH = 33;
  const square = Math.round(Math.sqrt(size));
  const R = mulberry32(7);
  const moves = stored.nodes.map(() => ({ x: R(), y: R() }));
  const column = inColumns(stored, 1, PITCH);
  return [
    { name: "stored", change: "the placement of the packer", graph: stored },
    { name: "column", change: "one column with a pitch of 33 units", graph: column },
    { name: "column-moved", change: "the column, with each box moved by up to 1 unit, so no two distances tie", graph: inColumns(stored, 1, PITCH, (i) => moves[i]!) },
    { name: "column-wide", change: "the column with twice the pitch", graph: inColumns(stored, 1, 2 * PITCH) },
    { name: "columns-2", change: "2 columns", graph: inColumns(stored, 2, PITCH) },
    { name: "columns-4", change: "4 columns", graph: inColumns(stored, 4, PITCH) },
    { name: "square", change: `${square} columns`, graph: inColumns(stored, square, PITCH) },
    { name: "square-moved", change: "the square, with each box moved by up to 1 unit", graph: inColumns(stored, square, PITCH, (i) => moves[i]!) },
    { name: "column-near", change: "the column, with each edge between boxes at most 5 places apart", graph: nearEdges(column, 5, 11) },
  ];
}

/** This function gives the count of routes on each drawn segment. */
function onSegments(routes: readonly Route[]): number[] {
  const users = new Map<string, Set<string>>();
  for (const r of routes) {
    for (let i = 1; i < r.points.length; i++) {
      const key = segmentKey(r.points[i - 1]!, r.points[i]!);
      if (key === undefined) continue;
      const set = users.get(key);
      if (set) set.add(r.edge);
      else users.set(key, new Set([r.edge]));
    }
  }
  return [...users.values()].map((s) => s.size);
}

const squares = (counts: readonly number[]): number => counts.reduce((sum, m) => sum + m * m, 0);

/** This function reads the cost of one arm. */
export function placementRow({ name, change, graph }: PlacementArm): PlacementRow {
  const router = ROUTERS.find((r) => r.name === "corners")!;
  const on = onSegments(router.route(graph).routes);
  const xs = graph.nodes.flatMap((n) => [n.box.x, n.box.x + n.box.w]);
  const ys = graph.nodes.flatMap((n) => [n.box.y, n.box.y + n.box.h]);
  const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const plan = follow(graph, candidatePlan({ graph }, SEARCH_DEFAULTS.from)).routes;
  const onPlan = onSegments(plan);
  const from = workCounts();
  searchRun({ graph }, SEARCH_DEFAULTS);
  const counts = workFrom(from);
  return {
    arm: name,
    change,
    aspect: Number((Math.max(w, h) / Math.min(w, h)).toFixed(1)),
    work: Number((workUnits(counts) / 1e6).toFixed(1)),
    counts,
    mostOnSegment: Math.max(...on),
    pairs: squares(on),
    start: { points: plan.reduce((sum, p) => sum + p.points.length, 0), mostOnSegment: Math.max(...onPlan), pairs: squares(onPlan) },
  };
}

/** One prediction, with the value that the record reads and the answer. */
export interface PredictionRead {
  readonly claim: string;
  readonly limit: string;
  readonly value: number;
  readonly met: boolean;
}

/** This function compares the predictions of the head of this module with the rows. */
export function predictions(rows: readonly PlacementRow[]): PredictionRead[] {
  const work = (arm: string): number => rows.find((r) => r.arm === arm)!.work;
  const ratio = (a: string, b: string): number => Number((work(a) / work(b)).toFixed(3));
  const within = (value: number): boolean => value > 0.75 && value < 1.25;
  const square = ratio("square", "column");
  const moved = ratio("column-moved", "column");
  const wide = ratio("column-wide", "column");
  const near = ratio("column-near", "column");
  const rank = Number(spearman(rows.map((r) => r.pairs), rows.map((r) => r.work)).toFixed(3));
  return [
    { claim: "The one column drives the work.", limit: "square / column < 0.333", value: square, met: square < 1 / 3 },
    { claim: "Ties do not drive the work.", limit: "0.75 < column-moved / column < 1.25", value: moved, met: within(moved) },
    { claim: "The gap does not drive the work.", limit: "0.75 < column-wide / column < 1.25", value: wide, met: within(wide) },
    { claim: "The length of the edges carries the column.", limit: "column-near / column < 0.333", value: near, met: near < 1 / 3 },
    { claim: "The squares of the counts on the segments follow the work.", limit: "rank correlation >= 0.9", value: rank, met: rank >= 0.9 },
  ];
}

/** This function gives the record of the rows. */
export function placementRecord(size: number, rows: readonly PlacementRow[], slice: readonly PlacementRow[], edges: number) {
  // The read that was chosen after the first run: the rank correlation of the work with the squares over the routes of the start plan.
  const afterwards = Number(spearman(rows.map((r) => r.start.pairs), rows.map((r) => r.work)).toFixed(3));
  return { schema: "search-placement/1", regenerate: REGENERATE, boxes: size, edges, options: SEARCH_DEFAULTS, predictions: predictions(rows), afterwards, rows, slice };
}

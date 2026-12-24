// The memory of the clearances: the near nodes of a segment are kept only when several routes draw the segment, and up to a limit.
import { describe, expect, it } from "vitest";
import { makeFixture } from "../fixtures.ts";
import type { Point } from "../geom.ts";
import { nodeGrid } from "../grid.ts";
import { nodeIndex, type Graph } from "../model.ts";
import { setPredicateSink } from "../predicate-sink.ts";
import { sharedRouter } from "../routers/shared.ts";
import { straightRouter } from "../routers/straight.ts";
import { Clearances, type DrawnSegments, type Ends } from "./clearances.ts";
import { CLEARANCE_CAP } from "./quality.ts";

const graph = makeFixture({ name: "dense", kind: "uniform", nodes: 60, edgesPerNode: 8, seed: 1 });

/** A drawn route and its ends. */
interface Drawn {
  readonly points: readonly Point[];
  readonly ends: Ends;
}

function drawnBy(board: Graph, routes: readonly { readonly edge: string; readonly points: readonly Point[] }[]): Drawn[] {
  const byId = nodeIndex(board);
  const edges = new Map(board.edges.map((e) => [e.id, e]));
  return routes.map(({ edge, points }) => ({ points, ends: { source: byId.get(edges.get(edge)!.source.node), target: byId.get(edges.get(edge)!.target.node) } }));
}

/** This function gives the painted segments of routes, by the exact text of their ends without a direction. */
function painted(routes: readonly Drawn[]): DrawnSegments {
  const ids = new Map<string, number>();
  const owners: number[][] = [];
  const drawn: number[] = [];
  routes.forEach(({ points }, n) => {
    for (let i = 1; i < points.length; i++) {
      const key = [points[i - 1]!, points[i]!].map((p) => `${p.x} ${p.y}`).sort().join(" ");
      const id = ids.get(key) ?? owners.push([]) - 1;
      ids.set(key, id);
      if (owners[id]!.at(-1) !== n) owners[id]!.push(n);
      drawn.push(id);
    }
  });
  return { drawn: Int32Array.from(drawn), owners };
}

/** This function gives the clearance of each route and the cost of the kept lists. With `plain`, a sink makes the walk of each segment of each route. */
function read(routes: readonly Drawn[], options: { readonly max?: number; readonly plain?: boolean } = {}): { readonly values: number[]; readonly kept: number } {
  setPredicateSink(options.plain === true ? { cross: () => {}, box: () => {}, nearest: () => {}, side: () => {} } : null);
  try {
    const clearances = new Clearances(nodeGrid(graph.nodes), CLEARANCE_CAP, painted(routes), options.max);
    return { values: routes.map((r) => clearances.next(r.points, r.ends)), kept: clearances.kept };
  } finally {
    setPredicateSink(null);
  }
}

const single = drawnBy(graph, straightRouter.route(graph).routes);
const shared = drawnBy(graph, sharedRouter({ name: "shared" }).route(graph).routes);
const reversed = shared.map((r, i) => (i % 2 === 0 ? r : { ...r, points: [...r.points].reverse() }));

describe("the clearances of routes", () => {
  it("keeps nothing for a segment that one route draws", () => {
    const got = read(single);
    expect(got.kept).toBe(0);
    expect(got.values).toEqual(read(single, { plain: true }).values);
    expect(new Set(got.values).size).toBeGreaterThan(20);
  });

  it("keeps the near nodes of shared segments, with the values of the plain walk", () => {
    for (const routes of [shared, reversed]) {
      const got = read(routes);
      expect(got.kept).toBeGreaterThan(0);
      expect(got.values).toEqual(read(routes, { plain: true }).values);
    }
  });

  it("stops to keep lists at its limit, with the same values", () => {
    const all = read(shared);
    const max = Math.floor(all.kept / 4);
    const got = read(shared, { max });
    expect(got.kept).toBeGreaterThanOrEqual(max);
    // The last list can pass the limit by its own size.
    expect(got.kept).toBeLessThan(max + graph.nodes.length + 4);
    expect(got.values).toEqual(all.values);
    expect(read(shared, { max: 0 })).toEqual({ values: all.values, kept: 0 });
  });
});

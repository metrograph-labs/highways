// The measures of a board where many routes share their segments: the same values as the plain forms, with less work.
import { describe, expect, it } from "vitest";
import { makeFixture } from "../fixtures.ts";
import { dist, type Point } from "../geom.ts";
import type { Graph, Result } from "../model.ts";
import { setPredicateSink, type PredicateSink } from "../predicate-sink.ts";
import { sharedRouter } from "../routers/shared.ts";
import { WORK } from "../work.ts";
import { checkProperties, TOLERANCE } from "./properties.ts";
import { measureQuality, type Quality } from "./quality.ts";

const SINK: PredicateSink = { cross: () => {}, box: () => {}, nearest: () => {}, side: () => {} };

const boards = [1, 2, 3].map((seed): { graph: Graph; result: Result } => {
  const graph = makeFixture({ name: "dense", kind: "uniform", nodes: 30, edgesPerNode: 40, seed });
  return { graph, result: sharedRouter({ name: "shared" }).route(graph) };
});

/** This function gives the board with `n` copies of each edge and of its route, so that many routes share each segment. */
function copied({ graph, result }: { graph: Graph; result: Result }, n: number): { graph: Graph; result: Result } {
  const copies = Array.from({ length: n }, (_, i) => `${i}/`);
  return {
    graph: { ...graph, edges: copies.flatMap((c) => graph.edges.map((e) => ({ ...e, id: c + e.id }))) },
    result: { ...result, routes: copies.flatMap((c) => result.routes.map((r) => ({ ...r, edge: c + r.edge }))) },
  };
}

/** This function measures the quality, and gives the steps of the grid walks. With `plain`, a sink makes the measure walk each segment of each route. */
function measured(graph: Graph, result: Result, plain: boolean): { readonly quality: Quality; readonly steps: number } {
  setPredicateSink(plain ? SINK : null);
  const before = WORK.sight;
  try {
    return { quality: measureQuality(graph, result), steps: WORK.sight - before };
  } finally {
    setPredicateSink(null);
  }
}

/** This function tells if the points hold the part in a row, as the check of the hard rules did it at first. */
function plainHolds(p: readonly Point[], part: readonly Point[]): boolean {
  for (let i = 0; i + part.length <= p.length; i++) if (part.every((q, j) => dist(q, p[i + j]!) <= TOLERANCE)) return true;
  return false;
}

describe("the measures of a dense board", () => {
  it("gives the bits of the quality of the plain walk, with fewer steps in the grid", () => {
    for (const board of boards) {
      const { graph, result } = copied(board, 10);
      const fast = measured(graph, result, false);
      const plain = measured(graph, result, true);
      expect(fast.quality).toEqual(plain.quality);
      expect(fast.steps).toBeLessThan(0.5 * plain.steps);
    }
  });

  it("finds the same broken runs as the plain walk", () => {
    let broken = 0;
    for (const { graph, result } of boards) {
      expect(checkProperties(graph, result)).toEqual([]);
      const moves = [0, 0.3, 0.5, 0.500001, 0.7];
      const runs = result.runs!.map((run, n) => {
        const d = moves[n % moves.length]!;
        const at = n % run.points.length;
        const points = run.points.map((p, i) => (i === at ? { x: p.x + d, y: p.y } : p));
        return { ...run, points: n % 2 === 0 ? points : points.reverse() };
      });
      const byEdge = new Map(result.routes.map((r) => [r.edge, r.points]));
      const want = runs.flatMap((run) => run.edges.filter((id) => !plainHolds(byEdge.get(id)!, run.points) && !plainHolds(byEdge.get(id)!, [...run.points].reverse())).map((edge) => `${run.id} ${edge}`));
      const got = checkProperties(graph, { ...result, runs }, 1e6).filter((v) => v.rule === "run-shared");
      expect(got.map((v) => `${v.detail.split(":")[0]!.slice(4)} ${v.edge}`)).toEqual(want);
      broken += want.length;
    }
    expect(broken).toBeGreaterThan(20);
  });

  it("reads the points of a route a few times, not one time for each run and place", () => {
    const { graph, result } = boards[0]!;
    let reads = 0;
    const counted = (p: Point): Point => ({
      get x() {
        reads++;
        return p.x;
      },
      get y() {
        return p.y;
      },
    });
    const routes = result.routes.map((r) => ({ ...r, points: r.points.map(counted) }));
    checkProperties({ ...graph, edges: [] }, { ...result, routes });
    expect(reads).toBeLessThanOrEqual(2 * routes.reduce((sum, r) => sum + r.points.length, 0));
  });
});

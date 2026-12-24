import { describe, expect, it } from "vitest";
import { checkProperties } from "./bench/properties.ts";
import { measureQuality } from "./bench/quality.ts";
import { rng } from "./fixtures.ts";
import type { Edge, Graph } from "./model.ts";
import { STAMPS } from "./stamps.ts";
import { KEYED_STRATEGIES } from "./strategies/opt-in.ts";
import { listStrategies } from "./strategies/model.ts";

/** This function gives a board of 4 rows of 4 boxes with 20 edges. Each coordinate is multiplied by `scale`. */
function board(scale: number): Graph {
  const R = rng(11);
  const nodes = Array.from({ length: 16 }, (_, i) => {
    const w = 80 + Math.floor(R() * 80);
    const h = 30 + Math.floor(R() * 40);
    return { id: `n${i}`, box: { x: scale * (260 * (i % 4) + Math.floor(R() * 40)), y: scale * (140 * Math.floor(i / 4) + Math.floor(R() * 40)), w: scale * w, h: scale * h } };
  });
  const edges: Edge[] = [];
  while (edges.length < 20) {
    const a = Math.floor(R() * 16);
    const b = Math.floor(R() * 16);
    if (a !== b) edges.push({ id: `e${edges.length}`, source: { node: `n${a}` }, target: { node: `n${b}` } });
  }
  return { nodes, edges };
}

/** This function gives the buckets that the grids fill during a call. */
function bucketsOf(call: () => unknown): number {
  const from = STAMPS.gridBuckets;
  call();
  return STAMPS.gridBuckets - from;
}

// Before the limit on the buckets, a scale of 100 filled up to 10 000 times more of them, and a scale of 1000 filled the memory.
describe("the work of a board does not grow with its scale", () => {
  for (const router of listStrategies(KEYED_STRATEGIES, "router")) {
    it(`${router.name} routes a board with coordinates 100 times and 1000 times larger`, { timeout: 30_000 }, () => {
      const usual = bucketsOf(() => router.run(board(1), router.defaults));
      for (const scale of [100, 1000]) {
        const graph = board(scale);
        let routes = 0;
        const buckets = bucketsOf(() => {
          routes = router.run(graph, router.defaults).routes.length;
        });
        expect(routes).toBe(20);
        expect(buckets, `${scale}`).toBeLessThan(100 * usual + 50_000);
      }
    });
  }

  it("the measures of the routes read a large board too", () => {
    const corners = listStrategies(KEYED_STRATEGIES, "router").find((r) => r.name === "corners")!;
    for (const scale of [100, 1000]) {
      const graph = board(scale);
      const result = corners.run(graph, corners.defaults);
      expect(bucketsOf(() => measureQuality(graph, result))).toBeLessThan(100_000);
      expect(bucketsOf(() => checkProperties(graph, result))).toBeLessThan(100_000);
    }
  });
});

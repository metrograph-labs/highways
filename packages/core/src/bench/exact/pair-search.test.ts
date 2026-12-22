// The search of the exact model gives the distances of Dijkstra to the last bit, and the landmarks make it open fewer nodes.
import { describe, expect, it } from "vitest";
import { rng } from "../../fixtures.ts";
import { dist, type Point } from "../../geom.ts";
import { PairSearch } from "./pair-search.ts";

interface Net {
  readonly points: readonly Point[];
  readonly links: readonly { readonly u: number; readonly v: number; readonly len: number }[];
}

/** This function gives a grid of points with noise. Each point links to its right and its lower neighbour, but a share of the links is not there. */
function net(side: number, missing: number, seed: number): Net {
  const random = rng(seed);
  const points = Array.from({ length: side * side }, (_, i) => ({ x: 40 * (i % side) + 30 * random(), y: 40 * Math.floor(i / side) + 30 * random() }));
  const links: { u: number; v: number; len: number }[] = [];
  const link = (u: number, v: number): void => {
    if (random() >= missing) links.push({ u, v, len: dist(points[u]!, points[v]!) });
  };
  for (let i = 0; i < points.length; i++) {
    if (i % side < side - 1) link(i, i + 1);
    if (i + side < points.length) link(i, i + side);
  }
  return { points, links };
}

/** This function gives the least distance from the start to each node: it relaxes each link until no distance changes. */
function reference({ points, links }: Net, start: number): number[] {
  const d = points.map(() => Infinity);
  d[start] = 0;
  for (let changed = true; changed; ) {
    changed = false;
    for (const { u, v, len } of links) {
      if (d[u]! + len < d[v]!) (d[v] = d[u]! + len), (changed = true);
      if (d[v]! + len < d[u]!) (d[u] = d[v]! + len), (changed = true);
    }
  }
  return d;
}

describe("the search between pairs of nodes", () => {
  it("gives the bits of the least distances, with each number of landmarks and targets", () => {
    const random = rng(1222);
    const pick = (n: number): number => Math.floor(random() * n);
    for (let run = 0; run < 200; run++) {
      const board = net(2 + pick(8), [0, 0.2, 0.5][pick(3)]!, 1 + pick(1e6));
      const n = board.points.length;
      const search = new PairSearch(board.points, board.links, { landmarks: pick(7) });
      const targets = Array.from({ length: 1 + pick(5) }, () => pick(n));
      for (const start of [0, pick(n)]) {
        const all = reference(board, start);
        expect(search.distances(start, targets), `run ${run}`).toEqual(targets.map((t) => all[t]));
      }
    }
  });

  it("opens fewer nodes with landmarks on a network with detours", () => {
    const board = net(40, 0.3, 7);
    const random = rng(3);
    const pairs = Array.from({ length: 200 }, () => [Math.floor(random() * 1600), Math.floor(random() * 1600)] as const);
    const opened = (landmarks: number): number => {
      const search = new PairSearch(board.points, board.links, { landmarks });
      for (const [a, b] of pairs) search.distances(a, [b]);
      return search.opened;
    };
    expect(opened(16)).toBeLessThan(0.5 * opened(0));
  });

  it("makes landmarks only for many searches", () => {
    const board = net(40, 0.3, 7);
    const opened = (searches: number): number => {
      const search = new PairSearch(board.points, board.links, { searches });
      for (let i = 0; i < 100; i++) search.distances(i, [1599 - i]);
      return search.opened;
    };
    expect(opened(10)).toBe(opened(0));
    expect(opened(2000)).toBeLessThan(opened(0));
  });
});

import { describe, expect, it } from "vitest";
import { routePairCrossings } from "./bench/quality.ts";
import { HIGHWAYS_FAMILIES, highwaysRegistry } from "./families/index.ts";
import { dist, type Point } from "./geom.ts";
import { edgePlugs } from "./highways/stretches.ts";
import { resolvePorts, splitFrames, type Graph, type Route, type Router } from "./model.ts";
import { ROUTERS } from "./routers/index.ts";
import { sharedRouter } from "./routers/shared.ts";
import { WayFinder } from "./ways.ts";

const reg = highwaysRegistry();

/** The families where the search floor chose the route before the tie rule. Their edges carry no key. */
const FAMILIES = ["hub-chain", "many-groups", "escape", "two-hubs", "frame-rows", "maze", "switchbox", "walled-level"];
const SEEDS = [0, 1, 2];
/** The search floors of the law. `shared` searches at 0.5 with its default options. */
const FLOORS = [1, 0.5, 0.25];

const boards = (): { readonly id: string; readonly board: Graph }[] =>
  FAMILIES.flatMap((family) => SEEDS.map((seed) => ({ id: `${family}/${seed}`, board: reg.generate(family, seed).graph })));

type Cost = (i: number, j: number, d: number) => number;
/** The cost functions of the law, each with its largest floor. A search with no function has the floor 1. The two others use the tie rule. */
const COSTS: readonly { readonly name: string; readonly cost: Cost | undefined; readonly largest: number }[] = [
  { name: "no function", cost: undefined, largest: 1 },
  { name: "the length", cost: (_i, _j, d) => d, largest: 1 },
  // Each third link is shared, so it has half of its cost. The function gives one cost for the two directions of a link.
  { name: "a shared third", cost: (i, j, d) => ((i + j) % 3 === 0 ? d / 2 : d), largest: 0.5 },
];

/** This function gives the corner path of each edge of a board at one search floor, as exact text. */
function pathsAt(board: Graph, floor: number, cost?: Cost): Map<string, string> {
  const { graph } = splitFrames(resolvePorts(board));
  const ways = new WayFinder(graph.nodes);
  const paths = new Map<string, string>();
  for (const { edge, ps, pt } of edgePlugs(graph)) {
    paths.set(edge.id, JSON.stringify(ways.corners.path(ways.out(ps!), ways.out(pt!), cost, floor) ?? null));
  }
  return paths;
}

/** This function gives the ids of the edges that have other bytes on the two lists. */
const differ = (a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): string[] => [...a].filter(([id, text]) => b.get(id) !== text).map(([id]) => id);

/** This function gives `true` when a point of the two lines moves over 1e-6, or when the lines have different lengths. */
const moved = (p: readonly Point[], q: readonly Point[] | undefined): boolean =>
  q === undefined || p.length !== q.length || p.some((v, i) => Math.abs(v.x - q[i]!.x) > 1e-6 || Math.abs(v.y - q[i]!.y) > 1e-6);

const lines = (routes: readonly Route[]): Map<string, readonly Point[]> => new Map(routes.map((r) => [r.edge, r.points]));

describe("the tie rule of the corner search (ROUTE-TIE)", () => {
  it.each(COSTS)("gives the same bytes at each search floor, with the cost: $name", ({ cost, largest }) => {
    const found: string[] = [];
    for (const { id, board } of boards()) {
      const base = pathsAt(board, FLOORS[0]! * largest, cost);
      for (const floor of FLOORS.slice(1)) found.push(...differ(base, pathsAt(board, floor * largest, cost)).map((edge) => `${id} ${edge} at ${floor * largest}`));
    }
    expect(found).toEqual([]);
  }, 120_000);

  it("gives a path of the same length with the rule and without it", () => {
    const lengthOf = (text: string): number => {
      const points = (JSON.parse(text) ?? []) as Point[];
      return points.slice(1).reduce((sum, p, i) => sum + dist(points[i]!, p), 0);
    };
    let moves = 0;
    for (const { id, board } of boards()) {
      const plain = pathsAt(board, 1);
      const ruled = pathsAt(board, 1, COSTS[1]!.cost);
      for (const [edge, text] of plain) expect(Math.abs(lengthOf(ruled.get(edge)!) - lengthOf(text)), `${id} ${edge}`).toBeLessThan(1e-6);
      moves += differ(plain, ruled).length;
    }
    // The two searches take other paths at some ties, so the test reads the rule.
    expect(moves).toBeGreaterThan(0);
  }, 120_000);

  it("reads a path at each floor, so the law does not hold on empty lists", () => {
    const { id, board } = boards()[0]!;
    const paths = pathsAt(board, 0.5);
    expect(paths.size, id).toBeGreaterThan(0);
    expect([...paths.values()].filter((text) => text !== "null").length, id).toBeGreaterThan(0);
  });

  it("walks back on a path of the cost of the search, also with a cost for each link", () => {
    let read = 0;
    for (const { id, board } of boards()) {
      const { graph } = splitFrames(resolvePorts(board));
      for (const linkCost of [0, 20]) {
        const ways = new WayFinder(graph.nodes, { linkCost });
        for (const { edge, ps, pt } of edgePlugs(graph)) {
          const found = ways.corners.pathAmong([{ point: ways.out(ps!), cost: 0 }], [{ point: ways.out(pt!), cost: 0 }]);
          if (found === undefined || found.points.length < 3) continue;
          // The links are the legs between two corners. The first leg and the last leg join a corner to an end, and they are not links.
          const length = found.points.slice(1).reduce((sum, p, i) => sum + dist(found.points[i]!, p), 0);
          expect(Math.abs(length + linkCost * (found.points.length - 3) - found.cost), `${id} ${edge.id} at ${linkCost}`).toBeLessThan(1e-6);
          read++;
        }
      }
    }
    expect(read).toBeGreaterThan(100);
  });

  it("adds no crossing pair to `shared-all` on the families", () => {
    // The search before the rule gives 35790 pairs on the boards of the first 31 families. The record route-tie has the read of each router. A family that comes later has no read of that search.
    const router = sharedRouter({ name: "shared-all" });
    let pairs = 0;
    for (const { name } of HIGHWAYS_FAMILIES.slice(0, 31)) for (const seed of SEEDS) pairs += routePairCrossings(router.route(reg.generate(name, seed).graph).routes).pairs;
    expect(pairs).toBeLessThanOrEqual(35_790);
  }, 120_000);

  it("makes `shared` with no key equal to `corners`", () => {
    const named = (name: string): Router => ROUTERS.find((r) => r.name === name)!;
    const corners = named("corners");
    const shared = named("shared");
    const found: string[] = [];
    for (const { id, board } of boards()) {
      const a = lines(corners.route(board).routes);
      const b = lines(shared.route(board).routes);
      for (const [edge, points] of a) if (moved(points, b.get(edge))) found.push(`${id} ${edge}`);
    }
    expect(found).toEqual([]);
  }, 120_000);
});

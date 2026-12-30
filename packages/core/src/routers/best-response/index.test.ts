import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { polylineLength, segmentsCross, type Point } from "../../geom.ts";
import { clustered } from "../../highways/fixtures.test-util.ts";
import type { Graph, Result } from "../../model.ts";
import { cornersRouter } from "../corners.ts";
import { turnsOf } from "../reroute/index.ts";
import { sharedRouter, type Way } from "../shared.ts";
import { BEST_RESPONSE_DEFAULTS, bestResponseRouter, bestResponseStrategy, bestResponseWays, type GameEnd } from "./index.ts";

/** This function counts the crossings of two ways, one pair of legs at a time. */
const crossings = (p: readonly Point[], q: readonly Point[]): number =>
  p.slice(1).reduce((s, b, i) => s + q.slice(1).filter((d, j) => segmentsCross(p[i]!, b, q[j]!, d)).length, 0);

/** This function gives the number that each move lowers: the lengths, the turns and each crossing one time. */
function potential(lines: readonly (readonly Point[])[], alpha: number, beta: number): number {
  let sum = 0;
  lines.forEach((p, i) => {
    sum += polylineLength(p) + beta * turnsOf(p);
    for (const q of lines.slice(i + 1)) sum += alpha * crossings(p, q);
  });
  return sum;
}

const board: Graph = clustered;
const lines = (r: Result): readonly (readonly Point[])[] => r.routes.map((x) => x.points);
const allCrossings = (r: Result): number => potential(lines(r), 1, 0) - potential(lines(r), 0, 0);

/** This function plays the game one round at a time, and it gives the potential after each round. */
function play(graph: Graph, rounds: number): { readonly after: readonly number[]; readonly ends: readonly GameEnd[] } {
  const after: number[] = [];
  const ends: GameEnd[] = [];
  sharedRouter({ name: "game", rule: () => undefined }, undefined, {
    refine: (ways, search) => {
      const read = (): number => potential(ways.filter((w: Way) => w.found).map((w) => w.seq), BEST_RESPONSE_DEFAULTS.alpha, BEST_RESPONSE_DEFAULTS.beta);
      after.push(read());
      for (let i = 0; i < rounds; i++) {
        ends.push(bestResponseWays(ways, search, { rounds: 1 }));
        after.push(read());
      }
    },
  }).route(graph);
  return { after, ends };
}

describe("the router best-response (WILD-024)", () => {
  it("lowers one number for the whole board with each round that moves an edge, and then stays", () => {
    const { after, ends } = play(board, 8);
    expect(ends[0]!.moves).toBeGreaterThan(0);
    ends.forEach((e, i) => {
      if (e.moves > 0) expect(after[i + 1]!, `round ${i}`).toBeLessThan(after[i]!);
      else expect(after[i + 1]!, `round ${i}`).toBe(after[i]!);
    });
    expect(ends.at(-1)).toEqual({ moves: 0, stable: true });
  });

  it("has fewer crossings than corners, and no route goes through a box", () => {
    const game = bestResponseRouter({ name: "best-response" }).route(board);
    expect(allCrossings(game)).toBeLessThan(0.9 * allCrossings(cornersRouter({ name: "corners" }).route(board)));
    expect(checkProperties(board, game, 1_000_000)).toEqual([]);
  });

  it("gives the same routes for each order of the edges", () => {
    const routes = (g: Graph): Map<string, readonly Point[]> => new Map(bestResponseRouter({ name: "x" }).route(g).routes.map((r) => [r.edge, r.points]));
    expect(routes({ ...board, edges: board.edges.toReversed() })).toEqual(routes(board));
  });

  it("gives the routes with no shared way when a crossing and a turn have no price", () => {
    const plain = sharedRouter({ name: "x", rule: () => undefined }).route(board);
    expect(bestResponseRouter({ name: "x", alpha: 0, beta: 0 }).route(board).routes).toEqual(plain.routes);
  });

  it("is the strategy `best-response` with the default options", () => {
    expect(bestResponseStrategy.run(board, bestResponseStrategy.defaults).routes).toEqual(bestResponseRouter({ name: "best-response" }).route(board).routes);
  });
});

/**
 * The router `best-response` (WILD-024): routing as a congestion game, after Rosenthal (1973).
 * Each edge is a player. Its cost is the length of its way, a price for each turn and a price for each crossing with the way of another edge.
 * A crossing costs its two edges the same price. So each move that lowers the cost of one edge lowers one number for the whole board, and the rounds come to an end.
 */
import { polylineLength, segmentsCross, type Point } from "../../geom.ts";
import { Grid, pointCell } from "../../grid.ts";
import type { Graph, Result, Router } from "../../model.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { turnsOf } from "../reroute/index.ts";
import { sharedRouter, type SharedSearch, type Way } from "../shared.ts";

/** The options of the router `best-response` (WILD-024). */
export interface BestResponseOptions {
  /** The price of one crossing, from 0 to 100. The default is 5. */
  readonly alpha: number;
  /** The price of one turn, from 0 to 20. The default is 4. */
  readonly beta: number;
  /** The largest number of rounds over all edges, from 1 to 10. The rounds stop sooner when no edge moves. The default is 4. */
  readonly rounds: number;
}

/** The default options of the router `best-response`. */
export const BEST_RESPONSE_DEFAULTS: Readonly<BestResponseOptions> = Object.freeze({ alpha: 5, beta: 4, rounds: 4 });

/** The declarations of the options of the router `best-response` (WILD-024). */
export const BEST_RESPONSE_SCHEMA: OptionSchema<BestResponseOptions> = {
  alpha: { type: "number", min: 0, max: 100, step: 1, marks: [0, 5, 100], default: 5, describe: "The price of one crossing with the way of another edge." },
  beta: { type: "number", min: 0, max: 20, step: 1, marks: [0, 4, 20], default: 4, describe: "The price of one turn of a way." },
  rounds: { type: "integer", min: 1, max: 10, step: 1, default: 4, describe: "The largest number of rounds over all edges. The rounds stop sooner when no edge moves." },
};

/** The count of the moves of a game, and the answer if the last round had no move. */
export interface GameEnd {
  readonly moves: number;
  /** This flag is true when no edge has a cheaper way in its search. */
  readonly stable: boolean;
}

/** One leg of a way in the grid of the legs. A dead leg belongs to a way that moved, or to the way of the search. */
interface Leg {
  readonly a: Point;
  readonly b: Point;
  live: boolean;
}

/**
 * This function plays the rounds of the game on the ways of a route (WILD-024). In each round, each edge searches its cheapest way against the ways of the other edges.
 * The search has no price of the turns, because it has no state for a turn. It has the price of the crossings on each leg between two corners.
 * The first leg and the last leg cost only their length in the search, so an edge can miss a cheaper way. The test of a move has each price, so a move always lowers the cost.
 * The edges with the most crossings go first. A tie goes to the id of the edge.
 */
export function bestResponseWays(ways: readonly Way[], search: SharedSearch, options: Partial<BestResponseOptions> = {}): GameEnd {
  const o = { ...BEST_RESPONSE_DEFAULTS, ...options };
  const points = search.points;
  const through = search.through;
  if (!points || !through) return { moves: 0, stable: false };
  const found = ways.filter((w) => w.found && w.seq.length >= 2);
  const grid = new Grid<Leg>(pointCell(found.flatMap((w) => w.seq), 64));
  const legs = new Map<Way, readonly Leg[]>();
  const lay = (w: Way): void => {
    const list = w.seq.slice(1).map((b, i): Leg => ({ a: w.seq[i]!, b, live: true }));
    for (const l of list) grid.addSegment(l, l.a, l.b);
    legs.set(w, list);
  };
  for (const w of found) lay(w);
  const setLive = (w: Way, live: boolean): void => {
    for (const l of legs.get(w)!) l.live = live;
  };
  const crossingsOf = (a: Point, b: Point): number => {
    let count = 0;
    grid.querySegment(a, b, 0, (l) => {
      if (l.live && segmentsCross(a, b, l.a, l.b)) count++;
    });
    return count;
  };
  const crossed = (seq: readonly Point[]): number => seq.slice(1).reduce((s, b, i) => s + crossingsOf(seq[i]!, b), 0);
  const costOf = (seq: readonly Point[]): number => polylineLength(seq) + o.beta * turnsOf(seq) + o.alpha * crossed(seq);
  const crossedAlone = (w: Way): number => {
    setLive(w, false);
    const count = crossed(w.seq);
    setLive(w, true);
    return count;
  };
  let moves = 0;
  for (let round = 0; round < Math.max(1, Math.floor(o.rounds)); round++) {
    const players = found
      .map((w) => ({ w, count: crossedAlone(w) }))
      .sort((p, q) => q.count - p.count || (p.w.edge.id < q.w.edge.id ? -1 : p.w.edge.id > q.w.edge.id ? 1 : 0));
    let moved = 0;
    for (const { w } of players) {
      setLive(w, false);
      const before = costOf(w.seq);
      const memo = new Map<number, number>();
      const next = through(
        w,
        (i, j, d) => {
          const k = search.link(i, j);
          let count = memo.get(k);
          if (count === undefined) memo.set(k, (count = crossingsOf(points[i]!, points[j]!)));
          return d + o.alpha * count;
        },
        1,
      );
      if (next && costOf(next.seq) < before - 1e-9) {
        w.seq = next.seq;
        w.ids = next.ids;
        w.held = true;
        lay(w);
        moved++;
      } else setLive(w, true);
    }
    moves += moved;
    if (moved === 0) return { moves, stable: true };
  }
  return { moves, stable: false };
}

/** This function makes the router `best-response` (WILD-024). It starts from the shortest way of each edge, with no shared way, and plays the rounds of `bestResponseWays`. */
export function bestResponseRouter(options: Partial<BestResponseOptions> & { readonly name: string; readonly maxNodes?: number }): Router {
  // An edge with no key shares with no edge, so the first ways are the ways of `corners`.
  return sharedRouter({ name: options.name, rule: () => undefined, ...(options.maxNodes === undefined ? {} : { maxNodes: options.maxNodes }) }, undefined, {
    refine: (ways, search) => {
      bestResponseWays(ways, search, options);
    },
  });
}

/**
 * The router strategy `best-response` (WILD-024). It is not a built-in router, so the benchmark and the hashes of `ROUTERS` do not change.
 * A screen module or a consumer adds it to a registry.
 */
export const bestResponseStrategy: Strategy<"router", BestResponseOptions> = defineStrategy({
  step: "router",
  name: "best-response",
  describe: "Best-response routing game (WILD-024). Each edge takes its cheapest way against the ways of the other edges, with a price for each crossing and each turn.",
  defaults: { ...BEST_RESPONSE_DEFAULTS },
  schema: BEST_RESPONSE_SCHEMA,
  maxNodes: 10_000,
  run: (graph: Graph, o: Readonly<BestResponseOptions>): Result => bestResponseRouter({ ...o, name: "best-response" }).route(graph),
});

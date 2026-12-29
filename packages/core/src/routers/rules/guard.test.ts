import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { SwapCrossings, drawnCrossings, measureQuality } from "../../bench/quality.ts";
import { inputGraph } from "../../bench/screen/forms.ts";
import { exactBoard } from "../../bench/screen/exact-set.ts";
import { SCREEN_SETS, screenInputs } from "../../bench/screen/index.ts";
import { census } from "../../census.test-util.ts";
import { rng } from "../../fixtures.ts";
import type { Point } from "../../geom.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { ENERGY_RULES, checkRules, rulesRouter, sendBack, type RuleGuard, type SolverOutcome } from "./index.ts";

/** This function gives a route from two pairs of numbers. */
const leg = (x0: number, y0: number, x1: number, y1: number): readonly Point[] => [
  { x: x0, y: y0 },
  { x: x1, y: y1 },
];

describe("the count of the guard", () => {
  it("is the count of `measureQuality`", () => {
    for (const graph of [hub, clustered]) {
      const result = sharedRouter({ name: "x", rule: byCollection }).route(graph);
      expect(drawnCrossings(result.routes.map((r) => r.points))).toBe(measureQuality(graph, result).crossings);
    }
  });

  it("is the count of `measureQuality` on each board of `screen-v3`, on the routes of `shared` and on moved points", () => {
    const inputs = screenInputs(SCREEN_SETS["screen-v3"]!);
    expect(inputs).toHaveLength(150);
    // The main check reads two boards of each family, and the census job reads the ten.
    for (const [seed, input] of inputs.filter((each) => each.seed < census(Infinity, 2)).entries()) {
      const graph = inputGraph(input);
      const result = sharedRouter({ name: "x", rule: byCollection }).route(graph);
      const random = rng(seed + 1);
      const moved = { ...result, routes: result.routes.map((r) => ({ ...r, points: r.points.map((p, k) => (k === 0 || k === r.points.length - 1 ? p : { x: p.x + 8 * (random() - 0.5), y: p.y + 8 * (random() - 0.5) })) })) };
      for (const each of [result, moved]) expect(drawnCrossings(each.routes.map((r) => r.points))).toBe(measureQuality(graph, each).crossings);
    }
  }, 120_000);
});

/** This function gives copies of the points that add to `reads` for each read of an x coordinate. */
const counted = (routes: readonly (readonly Point[])[], reads: { n: number }): Point[][] =>
  routes.map((points) =>
    points.map(({ x, y }) => ({
      get x() {
        reads.n++;
        return x;
      },
      y,
    })),
  );

describe("the count of one swap (GUARD-COUNT)", () => {
  it("is `drawnCrossings` after each swap, on two seeds of each family of `screen-v3`", () => {
    const inputs = screenInputs(SCREEN_SETS["screen-v3"]!).filter((each) => each.seed < census(2, 1));
    expect(inputs.length).toBeGreaterThanOrEqual(census(26, 13));
    let changes = 0;
    for (const [seed, input] of inputs.entries()) {
      const random = rng(seed + 1);
      const first = sharedRouter({ name: "x", rule: byCollection }).route(inputGraph(input)).routes.map((r) => r.points);
      // A third of the routes stay as they are, a third move by a fraction of a pixel, and a third move more. So the runs join and part.
      const second = first.map((points) => {
        const size = [0, 0.3, 12][Math.floor(3 * random())]!;
        return size === 0 ? points : points.map((p, k) => (k === 0 || k === points.length - 1 ? p : { x: p.x + size * (random() - 0.5), y: p.y + size * (random() - 0.5) }));
      });
      const board = new SwapCrossings(first, second);
      const now = [...first];
      expect(board.count()).toBe(drawnCrossings(now));
      let before = board.count();
      for (let k = 0; k < 25; k++) {
        const route = Math.floor(first.length * random());
        board.swap(route);
        now[route] = now[route] === first[route] ? second[route]! : first[route]!;
        expect(board.points(route)).toBe(now[route]);
        const count = board.count();
        expect(count).toBe(drawnCrossings(now));
        if (count !== before) changes++;
        before = count;
      }
    }
    expect(changes).toBeGreaterThan(100);
  }, 120_000);

  it("is `drawnCrossings` where one route paints a segment two times, and where two routes paint the same segment", () => {
    const back = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 20 }];
    const first = [leg(10, -10, 10, 10), leg(10, -10, 10, 10), leg(0, 5, 20, 5), back];
    const second = [leg(10, 0, 10, 10), leg(10, 5, 30, 5), leg(0, -5, 20, -5), leg(0, 0, 20, 0)];
    const board = new SwapCrossings(first, second);
    const now = [...first];
    const seen = new Set<number>();
    // The Gray code reads each of the 16 sets of forms one time, with one swap for each step.
    for (let step = 1; step <= 16; step++) {
      expect(board.count()).toBe(drawnCrossings(now));
      seen.add(board.count());
      const route = Math.min(3, 31 - Math.clz32(step & -step));
      board.swap(route);
      now[route] = now[route] === first[route] ? second[route]! : first[route]!;
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it("is `drawnCrossings` where the two forms together have more segments than the exact count takes", () => {
    const comb = (y: number): Point[] => Array.from({ length: 10_100 }, (_, i) => ({ x: 4 * i, y: y + 30 * (i % 2) }));
    const first = [comb(0), leg(0, 15, 400, 15)];
    const second = [comb(10), leg(0, 200, 400, 200)];
    const board = new SwapCrossings(first, second);
    expect(board.count()).toBe(drawnCrossings(first));
    expect(board.count()).toBeGreaterThan(90);
    board.swap(1);
    expect(board.count()).toBe(drawnCrossings([first[0]!, second[1]!]));
    expect(board.count()).toBe(0);
  });

  it("refuses two lists with different lengths", () => {
    expect(() => new SwapCrossings([leg(0, 0, 1, 1)], [])).toThrow(RangeError);
  });

  it("lets the guard read few points, not the board for each route that it tries", () => {
    const random = rng(5);
    const first = Array.from({ length: 120 }, (_, i) => leg(0, 10 * i, 1000, 10 * i));
    const points = first.map((p, i) => (i % 3 === 0 ? leg(0, 10 * i, 1000, 10 * i + 60 * random()) : p));
    const full = { n: 0 };
    drawnCrossings(counted(points, full));
    const reads = { n: 0 };
    const { sent, counts } = sendBack(counted(points, reads), counted(first, reads));
    expect(sent).toBeGreaterThan(5);
    expect(counts).toBeGreaterThan(200);
    // The first count reads the two forms, and the runs of a pair read two routes. A count of the board for each trial reads `counts * full`.
    expect(reads.n).toBeLessThan((counts * full.n) / 10);
  });
});

describe("the guard `routes` (RENDER-RULES)", () => {
  it("sends back both routes of a pair, where no single route lowers the count", () => {
    const first = [leg(0, 0, 10, 0), leg(0, 5, 10, 5)];
    const points = [leg(0, -1, 10, 6), leg(0, 6, 10, -1)];
    expect(sendBack(points, first)).toMatchObject({ sent: 2 });
    expect(points).toEqual(first);
    expect(points[0]).toBe(first[0]);
  });

  it("sends back first the route with the largest fall of the count, and keeps the rest", () => {
    const first = [leg(0, 0, 10, 0), leg(0, 20, 10, 20), leg(20, 0, 20, 2), leg(25, 0, 25, 2), leg(30, 0, 30, 2)];
    const crossing = leg(19, 1, 40, 1);
    const keeper = leg(0, 21, 10, 21);
    const points = [crossing, keeper, first[2]!, first[3]!, first[4]!];
    expect(sendBack(points, first)).toMatchObject({ sent: 1 });
    expect(points[0]).toBe(first[0]);
    expect(points[1]).toBe(keeper);
  });

  it("changes nothing when the count does not rise, and makes two counts", () => {
    const first = [leg(0, 0, 10, 0), leg(0, 5, 10, 5)];
    const points = [leg(0, 1, 10, 1), first[1]!];
    expect(sendBack(points, first)).toEqual({ sent: 0, counts: 2 });
    expect(points[0]).not.toBe(first[0]);
  });

  it("refuses a guard that the language does not have", () => {
    expect(checkRules({ ...ENERGY_RULES, guard: "routes" })).toEqual([]);
    expect(checkRules({ ...ENERGY_RULES, guard: "none" as RuleGuard })).toHaveLength(1);
  });

  it("gives the same routes for a file with no guard and for the guard `board`", () => {
    const a = rulesRouter({ name: "x", rule: byCollection, rules: ENERGY_RULES }).route(hub);
    expect(rulesRouter({ name: "x", rule: byCollection, rules: { ...ENERGY_RULES, guard: "board" } }).route(hub)).toEqual(a);
  }, 60_000);

  it("adds no crossing and no break of a hard rule, and gives the same routes for the same board", () => {
    // On each small board, the solver adds a crossing when the guard reads the whole board. So the guard `routes` has work on each of them.
    const small = [exactBoard("clustered", 24, 1), exactBoard("hubs", 24, 2), exactBoard("collections", 24, 1)];
    for (const graph of small) {
      let whole: SolverOutcome | undefined;
      rulesRouter({ name: "x", rule: byCollection, preset: "energy", descent: "gradient", guard: "board", variable: "points", report: (seen) => (whole = seen) }).route(graph);
      expect(whole?.dropped).toBe("crossings");
    }
    for (const graph of census([hub, clustered, ...small], small)) {
      let outcome: SolverOutcome | undefined;
      const options = { name: "x", rule: byCollection, preset: "energy", descent: "gradient", guard: "routes", variable: "points" } as const;
      const first = rulesRouter({ ...options, report: (seen) => (outcome = seen) }).route(graph);
      expect(rulesRouter(options).route(graph)).toEqual(first);
      const base = sharedRouter({ name: "x", rule: byCollection }).route(graph);
      expect(measureQuality(graph, first).crossings).toBeLessThanOrEqual(measureQuality(graph, base).crossings);
      expect(checkProperties(graph, first, 1_000_000)).toEqual([]);
      expect(outcome?.dropped).not.toBe("crossings");
    }
  }, 120_000);
});

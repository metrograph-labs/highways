import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { benchTracks, farLinks, junctionCrossings } from "../bench/room.ts";
import { routePairCrossings } from "../bench/quality.ts";
import { CASES, nestedGridBoard, packedGridBoard } from "../cases.ts";
import type { LevelLink, Node } from "../model.ts";
import { boardGaps, makeRoom, roomLinks } from "./index.ts";
import { gapLanes, type LaneTracks } from "./lanes.ts";
import { density, leftEdgeLanes, type Piece } from "./pieces.ts";
import { doglegWays, greedyWays, laneCount, trackCrossings, wholeWays, type TrackWay } from "./tracks.ts";

/** This function gives a piece from `lo` to `hi`, with the sides of its two turns. */
const piece = (link: number, lo: number, hi: number, near: number, far: number): Piece => ({ link, seg: 2, lo, hi, turns: [[lo, near], [hi, far]] });

/** This function gives random pieces of one gap, with a seed. */
function pieces(seed: number, n = 24): Piece[] {
  const random = mulberry32(seed);
  const side = (): number => (random() < 0.5 ? -1 : 1);
  return Array.from({ length: n }, (_, i) => {
    const lo = Math.floor(random() * 90);
    return piece(i, lo, lo + 1 + Math.floor(random() * 40), side(), side());
  });
}

const lanesOf = (list: readonly Piece[]): number => laneCount(wholeWays(list, leftEdgeLanes(list, true)));

/** This function checks that each way starts at its piece, goes forward and shares no lane with another way at one place. */
function checkWays(list: readonly Piece[], ways: readonly TrackWay[]): void {
  const parts = ways.flatMap((w, i) => {
    expect(w[0]!.from).toBe(list[i]!.lo);
    return w.map((p, k) => {
      const to = w[k + 1]?.from ?? list[i]!.hi;
      expect(to).toBeGreaterThan(p.from);
      expect(p.lane).not.toBe(w[k + 1]?.lane);
      return { of: i, lane: p.lane, lo: p.from, hi: to };
    });
  });
  for (const a of parts) for (const b of parts) if (a.of < b.of && a.lane === b.lane) expect(Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo)).toBeLessThanOrEqual(1e-6);
}

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

describe("the rule dogleg (EDA-005)", () => {
  it("splits the middle piece of a chain of three, so two lanes are enough", () => {
    // The turns at 10 and 20 cross when the second piece is before the first one. The turns at 50 and 60 do the same for the third piece and the second one.
    const chain = [piece(0, 0, 20, -1, -1), piece(1, 10, 60, 1, -1), piece(2, 50, 80, 1, -1)];
    expect(density(chain)).toBe(2);
    expect(lanesOf(chain)).toBe(3);
    const ways = doglegWays(chain, 1);
    expect(laneCount(ways)).toBe(2);
    expect(ways.map((w) => w.length)).toEqual([1, 2, 1]);
    // The change is between the two turns that made the chain.
    expect(ways[1]![1]!.from).toBeGreaterThan(20);
    expect(ways[1]![1]!.from).toBeLessThan(50);
    checkWays(chain, ways);
  });

  it("never uses more lanes than the left-edge rule, and changes a lane only when that gives fewer lanes", () => {
    let fewer = 0;
    for (const seed of SEEDS) {
      const list = pieces(seed);
      for (const maxJogs of [0, 1, 3]) {
        const ways = doglegWays(list, maxJogs);
        checkWays(list, ways);
        const n = laneCount(ways);
        expect(n).toBeGreaterThanOrEqual(density(list));
        expect(Math.max(...ways.map((w) => w.length - 1))).toBeLessThanOrEqual(maxJogs);
        if (n < lanesOf(list)) fewer++;
        else expect(ways).toEqual(wholeWays(list, leftEdgeLanes(list, true)));
      }
    }
    expect(fewer).toBeGreaterThan(0);
  });
});

describe("the rule greedy (EDA-006)", () => {
  it("uses the density of the gap, and no two pieces share a lane at one place", () => {
    for (const seed of SEEDS) {
      const list = pieces(seed);
      const ways = greedyWays(list, 1);
      checkWays(list, ways);
      expect(laneCount(ways)).toBe(density(list));
    }
  });

  it("moves a piece only when that removes crossings: with the cost 2 it moves none, and with the cost 1 it has fewer crossings", () => {
    let still = 0;
    let moving = 0;
    for (const seed of SEEDS) {
      const list = pieces(seed);
      const none = greedyWays(list, 2);
      expect(none.every((w) => w.length === 1)).toBe(true);
      still += trackCrossings(list, none);
      moving += trackCrossings(list, greedyWays(list, 1));
    }
    expect(moving).toBeLessThan(0.95 * still);
  });
});

describe("the option spareLanes of greedy (EDA-006)", () => {
  it("adds lanes up to the count of the left-edge rule only, and has fewer crossings than the density alone", () => {
    const crossings = [0, 0, 0];
    for (const seed of SEEDS) {
      const list = pieces(seed);
      expect(greedyWays(list, 2, 0)).toEqual(greedyWays(list, 2));
      for (const spare of [0, 1, 2]) {
        const ways = greedyWays(list, 2, spare);
        checkWays(list, ways);
        const n = laneCount(ways);
        expect(n).toBeLessThanOrEqual(Math.min(density(list) + spare, Math.max(density(list), lanesOf(list))));
        // Each lane up to the last one has a piece.
        expect(new Set(ways.flatMap((w) => w.map((p) => p.lane))).size).toBe(n);
        crossings[spare]! += trackCrossings(list, ways);
      }
    }
    expect(crossings[1]!).toBeLessThan(crossings[0]!);
    expect(crossings[2]!).toBeLessThan(crossings[1]!);
  });
});

describe("the option minPart (EDA-005 and EDA-006)", () => {
  /** This function gives the length of the shortest part of the pieces that change their lane. */
  const shortest = (list: readonly Piece[], ways: readonly TrackWay[]): number =>
    Math.min(...ways.flatMap((w, i) => (w.length < 2 ? [] : w.map((p, k) => (w[k + 1]?.from ?? list[i]!.hi) - p.from))));

  it.each([
    ["dogleg", (list: readonly Piece[], minPart: number) => doglegWays(list, 3, minPart)],
    ["greedy", (list: readonly Piece[], minPart: number) => greedyWays(list, 1, 0, minPart)],
  ] as const)("keeps each part of a changed piece at the length or longer with %s, and still changes some pieces", (_name, rule) => {
    const free: number[] = [];
    const kept: number[] = [];
    for (const seed of SEEDS) {
      const list = pieces(seed);
      expect(rule(list, 0)).toEqual(_name === "dogleg" ? doglegWays(list, 3) : greedyWays(list, 1));
      free.push(shortest(list, rule(list, 0)));
      const ways = rule(list, 6);
      checkWays(list, ways);
      kept.push(shortest(list, ways));
    }
    expect(Math.min(...free)).toBeLessThan(6);
    expect(Math.min(...kept)).toBeGreaterThanOrEqual(6 - 1e-6);
    expect(Math.min(...kept)).toBeLessThan(Infinity);
  });
});

describe("gapLanes with the new rules", () => {
  const open = (board: { nodes: readonly Node[]; edges: Parameters<typeof farLinks>[0]["edges"] }) => ({ nodes: makeRoom(board.nodes, roomLinks(board), { gutter: 8, spacing: 4 }).items, edges: board.edges });
  const boards = [
    ["packed-grid", open(packedGridBoard())],
    ["nested-grid", open(nestedGridBoard())],
    ["case-many-groups", CASES.find((c) => c.name === "case-many-groups")!.make()],
  ] as const;

  it.each(boards)("keeps the plugs, the axes of the legs and the gaps on %s", (_name, board) => {
    const level = farLinks(board);
    const gaps = boardGaps(board.nodes);
    for (const tracks of ["dogleg", "greedy"] as const) {
      const drawn = gapLanes(board.nodes, level, { tracks });
      expect(drawn.some((l, i) => l.points.length > level[i]!.points.length)).toBe(true);
      drawn.forEach((l, i) => {
        const p = l.points;
        const q = level[i]!.points;
        expect([p[0], p[p.length - 1]]).toEqual([q[0], q[q.length - 1]]);
        for (let k = 1; k < p.length; k++) expect(Math.min(Math.abs(p[k]!.x - p[k - 1]!.x), Math.abs(p[k]!.y - p[k - 1]!.y))).toBeLessThan(1e-6);
        if (p.length === q.length) return;
        // Each new point is inside a gap of the board.
        for (const c of p.slice(2, -2)) expect(gaps.some((g) => c[g.axis] > g.at - g.width && c[g.axis] < g.at)).toBe(true);
      });
    }
  });

  it.each(boards)("with more passes, no board gets more crossings, and one pass is the default (EDA-013), on %s", (_name, board) => {
    const level = farLinks(board);
    const pairs = (passes: number): number => routePairCrossings(gapLanes(board.nodes, level, { tracks: "left-edge", passes })).pairs;
    expect(gapLanes(board.nodes, level, { tracks: "left-edge", passes: 1 })).toEqual(gapLanes(board.nodes, level, { tracks: "left-edge" }));
    expect(pairs(8)).toBeLessThan(pairs(1));
  });

  it("reads the options minPart and spareLanes in the unit of the lanes", () => {
    const [, board] = boards[1];
    const level = farLinks(board);
    const draw = (options: Parameters<typeof gapLanes>[2]): LevelLink[] => gapLanes(board.nodes, level, { spacing: 4, ...options });
    const extra = (drawn: readonly LevelLink[]): number => drawn.reduce((n, l, i) => n + l.points.length - level[i]!.points.length, 0);
    const least = (drawn: readonly LevelLink[]): number => routePairCrossings(drawn).pairs;
    expect(extra(draw({ tracks: "greedy", minPart: 20 }))).toBeLessThan(extra(draw({ tracks: "greedy" })));
    expect(extra(draw({ tracks: "dogleg", minPart: 1e6 }))).toBe(0);
    expect(least(draw({ tracks: "greedy", jogCost: 2, spareLanes: 2 }))).toBeLessThan(least(draw({ tracks: "greedy", jogCost: 2 })));
  });

  it("gives the lanes of the bench: the dogleg rule is below the left edge, and the greedy rule is at the density", () => {
    const rows = benchTracks("nested-grid", nestedGridBoard()).filter((r) => r.board === "open" && r.option === "");
    const lanes = (tracks: LaneTracks): number => rows.find((r) => r.tracks === tracks)!.lanes;
    expect(lanes("dogleg")).toBeLessThanOrEqual(0.95 * lanes("left-edge"));
    expect(lanes("greedy")).toBe(rows[0]!.density);
  });
});

describe("junctionCrossings (EDA-007)", () => {
  /** Four boxes with one junction from 10 to 20 on each axis. */
  const boxes: Node[] = [0, 20].flatMap((x) => [0, 20].map((y) => ({ id: `${x}-${y}`, box: { x, y, w: 10, h: 10 } })));
  const at = { top: 0, right: 1, bottom: 2, left: 3 } as const;
  type Side = keyof typeof at;
  /** The place of an end on the border of the junction, in clockwise order. */
  const turn = (side: Side, v: number): number => 10 * at[side] + (side === "top" || side === "right" ? v - 10 : 20 - v);
  /** This function gives the lane from one side of the junction to another side. The lane on the side `top` or `bottom` is at the place `x`, and the other lane is at `y`. */
  const lane = (a: Side, b: Side, x: number, y: number, bx = x, by = y): { link: LevelLink; ends: [number, number] } => {
    const end = (s: Side, u: number, v: number) => (s === "top" ? { x: u, y: 0 } : s === "bottom" ? { x: u, y: 30 } : s === "left" ? { x: 0, y: v } : { x: 30, y: v });
    const [p, q] = [end(a, x, y), end(b, bx, by)];
    const upright = a === "top" || a === "bottom";
    const straight = p.x === q.x || p.y === q.y;
    return {
      link: { source: "0-0", target: "20-20", count: 1, points: straight ? [p, q] : [p, upright ? { x: p.x, y: q.y } : { x: q.x, y: p.y }, q] },
      ends: [turn(a, upright ? x : y), turn(b, b === "top" || b === "bottom" ? bx : by)],
    };
  };
  const shapes: readonly (readonly [Side, Side])[] = [["top", "right"], ["top", "left"], ["bottom", "right"], ["bottom", "left"], ["top", "bottom"], ["left", "right"]];

  it("has an odd count only for two lanes whose ends alternate, so fixed ends leave a switchbox only the pairs that cross two times", () => {
    let spare = 0;
    let once = 0;
    for (const [a1, b1] of shapes)
      for (const [a2, b2] of shapes)
        for (const [x1, x2] of [[12, 17], [17, 12]] as const)
          for (const [y1, y2] of [[13, 16], [16, 13]] as const) {
            const P = lane(a1, b1, x1, y1);
            const Q = lane(a2, b2, x2, y2);
            const [lo, hi] = [Math.min(...P.ends), Math.max(...P.ends)];
            const alternate = Q.ends.filter((e) => e > lo && e < hi).length === 1;
            const read = junctionCrossings(boxes, [P.link, Q.link]);
            expect(read.crossings - read.spare, `${a1}-${b1} ${a2}-${b2} ${x1} ${y1}`).toBe(alternate ? 1 : 0);
            spare += read.spare;
            once += read.crossings - read.spare;
          }
    expect(once).toBeGreaterThan(0);
    // Two lanes in opposite corners can cross two times.
    expect(spare).toBeGreaterThan(0);
  });
});

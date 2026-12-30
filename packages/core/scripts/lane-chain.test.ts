// The gate of the chain of one lane width (`chainLanes`) on the boards of the families. The counts are deterministic, and no time is read.
import { describe, expect, it } from "vitest";
import { crossingPairs } from "../src/bench/measures/crossing-pairs.ts";
import { checkRoutes, flagged } from "../src/bench/measures/through-check.ts";
import { census } from "../src/census.test-util.ts";
import { HIGHWAYS_FAMILIES, highwaysRegistry } from "../src/families/index.ts";
import { chainLanes } from "../src/lane-chain.ts";
import { ROUTERS } from "../src/routers/index.ts";
import { laneOffset, laneRoutes, runKey, segmentsOf, type SegmentGraph } from "../src/segments.ts";
import { LANES, painted } from "./through-check-rows.ts";

/** The views of the lanes. */
type View = "room" | "chain" | "narrow";

/** The counts of one view of the lanes. `gap` is the mean distance between two lanes of a way, in units of the board. */
interface Counts {
  pairs: number;
  points: number;
  outOfRoom: number;
  flagged: number;
  gap: number;
}

/**
 * The counts of the lanes on the families, with three seeds each.
 * `room` has the lanes as the room gives them, and `chain` has one width along each chain.
 * `narrow` has no room and no step of the width: each way has its lanes 1 unit apart. So `narrow` is the count that the narrowness alone gives.
 * Without the room, `shared-all` has 35047 pairs, and its lanes go into the boxes. With the room, it has 934 pairs more.
 * The chain removes 266 of them, and 13 pairs are left over the count of `narrow`. The rest of the rise comes from the narrow lanes, and no rule for the steps can remove it.
 * The families `nested`, `tree` and `geometric` then came to the list. They add 67 pairs to `shared`, and 26 marked lanes that go into a nested box.
 * The tie rule of the search (ROUTE-TIE) then moved the routes of `shared` and `shared-all`. With `room`, `shared` has 20 pairs fewer, and `shared-all` has 13 pairs more.
 * The families `pinwheel`, `butterfly` and `swimlanes` then came to the list. They add 410 pairs and 22 flagged lanes to `shared`.
 * The families `schema`, `bus` and `bricks` then came to the list. They add 594 pairs to `shared`, and no flagged lane.
 * The 8 families of batch 9 then came to the list. They add 692 pairs to `shared`, and no flagged lane.
 * The 3 families of batch 10 then came to the list. They add 2504 pairs to `shared`, and no flagged lane.
 * `narrow` marks no lane, because its room is a value of this test and not the room of the board.
 */
const COUNTS: Record<string, Record<View, Counts>> = {
  shared: {
    room: { pairs: 36594, points: 40608, outOfRoom: 2, flagged: 349, gap: 3.843 },
    chain: { pairs: 36599, points: 40498, outOfRoom: 2, flagged: 349, gap: 2.349 },
    narrow: { pairs: 36585, points: 40403, outOfRoom: 0, flagged: 349, gap: 1 },
  },
  sections: {
    room: { pairs: 44843, points: 59470, outOfRoom: 22, flagged: 363, gap: 3.366 },
    chain: { pairs: 44693, points: 58569, outOfRoom: 22, flagged: 363, gap: 2.442 },
    narrow: { pairs: 44525, points: 58030, outOfRoom: 0, flagged: 363, gap: 1 },
  },
  "shared-all": {
    room: { pairs: 40358, points: 48388, outOfRoom: 731, flagged: 1042, gap: 2.316 },
    chain: { pairs: 40077, points: 46747, outOfRoom: 731, flagged: 1042, gap: 1.268 },
    narrow: { pairs: 40079, points: 46678, outOfRoom: 0, flagged: 1042, gap: 0.985 },
  },
};

/** The counts of the part that the main check reads: one seed of each family, without the families of `LARGE`. */
const PART_COUNTS: Record<string, Record<View, Counts>> = {
  shared: {
    room: { pairs: 7132, points: 7933, outOfRoom: 0, flagged: 126, gap: 4.34 },
    chain: { pairs: 7132, points: 7914, outOfRoom: 0, flagged: 126, gap: 3.205 },
    narrow: { pairs: 7125, points: 7907, outOfRoom: 0, flagged: 126, gap: 1 },
  },
  sections: {
    room: { pairs: 8483, points: 11066, outOfRoom: 3, flagged: 129, gap: 3.78 },
    chain: { pairs: 8479, points: 10999, outOfRoom: 3, flagged: 129, gap: 3.05 },
    narrow: { pairs: 8460, points: 10938, outOfRoom: 0, flagged: 129, gap: 1 },
  },
  "shared-all": {
    room: { pairs: 7466, points: 8503, outOfRoom: 68, flagged: 193, gap: 2.823 },
    chain: { pairs: 7417, points: 8235, outOfRoom: 68, flagged: 193, gap: 1.511 },
    narrow: { pairs: 7422, points: 8205, outOfRoom: 0, flagged: 193, gap: 0.992 },
  },
};

/** The families whose painted lanes take most of the time. Only the census job counts them. */
const LARGE: readonly string[] = ["many-groups", "uneven-sizes", "parallel-edges", "two-hubs", "fan-out"];

/** The boards that this run counts. */
const FAMILIES = HIGHWAYS_FAMILIES.filter((f) => census(true, !LARGE.includes(f.name)));
const SEEDS = census(3, 1);

/** This function gives the counts of a router over the boards. */
function countsOf(name: string): Record<View, Counts> {
  const router = ROUTERS.find((r) => r.name === name)!;
  const registry = highwaysRegistry();
  const sums: Partial<Record<View, Counts & { lanes: number }>> = {};
  for (const family of FAMILIES)
    for (let seed = 0; seed < SEEDS; seed++) {
      const { graph } = registry.generate(family.name, seed);
      const room = segmentsOf(router.route(graph));
      const open = new Set(room.segments.filter((s) => s.count > 1).map((s) => runKey(s.edges)));
      // This room gives each lane the least distance.
      const narrow: SegmentGraph = { ...room, segments: room.segments.map((s) => (s.count > 1 ? { ...s, room: { left: (s.count - 1) / 2 + 1, right: (s.count - 1) / 2 + 1 } } : s)) };
      const views: Record<View, SegmentGraph> = { room, chain: chainLanes(room, open, LANES.width, LANES.maxWidth), narrow };
      for (const [view, g] of Object.entries(views) as [View, SegmentGraph][]) {
        const sum = (sums[view] ??= { pairs: 0, points: 0, outOfRoom: 0, flagged: 0, gap: 0, lanes: 0 });
        const pairs = crossingPairs(painted(graph, g, open).lines);
        sum.pairs += pairs.size;
        for (const n of pairs.values()) sum.points += n;
        const routes = laneRoutes(g, open, LANES.width, LANES.maxWidth);
        sum.outOfRoom += routes.filter((r) => r.outOfRoom).length;
        sum.flagged += checkRoutes(graph, routes).filter(flagged).length;
        for (const s of g.segments) {
          if (s.count < 2) continue;
          const spacing = Math.min(LANES.width, LANES.maxWidth / (s.count - 1));
          sum.gap += laneOffset(s, 0, spacing).offset - laneOffset(s, s.count - 1, spacing).offset;
          sum.lanes += s.count - 1;
        }
      }
    }
  return Object.fromEntries(Object.entries(sums).map(([view, { lanes, gap, ...rest }]) => [view, { ...rest, gap: Math.round((gap / lanes) * 1000) / 1000 }])) as Record<View, Counts>;
}

describe("one lane width along a chain of ways, on the families", () => {
  it.each(["shared", "sections", "shared-all"])("holds the painted crossings of %s", (name) => {
    const counts = countsOf(name);
    expect(counts).toEqual(census(COUNTS, PART_COUNTS)[name]);
    // The chain makes no room larger, so it puts no more lanes in a box and marks no more lanes.
    expect([counts.chain.outOfRoom, counts.chain.flagged]).toEqual([counts.room.outOfRoom, counts.room.flagged]);
    expect(counts.chain.points).toBeLessThan(counts.room.points);
    // The price of the chain: the lanes are nearer to each other.
    expect(counts.chain.gap).toBeLessThan(counts.room.gap);
  }, 180_000);
});

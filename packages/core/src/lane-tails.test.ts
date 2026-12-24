import { describe, expect, it } from "vitest";
import { makeFixture, rng } from "./fixtures.ts";
import type { Point } from "./geom.ts";
import { byBundle, byRun, laneRelation, mergeSort, observeLanes, placeHolders, placeKnown, placeRoutes, runPlace, type PlacedRoute, type RunPlace } from "./lane-order.ts";
import { RouteTails } from "./lane-tails.ts";
import type { Route } from "./model.ts";
import { sharedRouter } from "./routers/shared.ts";
import { WORK } from "./work.ts";

// The lane order reads the common points of two routes from a table, and it gives the order of the walk.

const RUN: readonly Point[] = [
  { x: 0, y: 0 },
  { x: 50, y: 0 },
  { x: 100, y: 0 },
];

/** A pool of point objects on a grid, so that two routes often hold the same object. Some points are copies, and some are a small distance off. */
function poolOf(r: () => number): (x: number) => Point {
  const kept = new Map<string, Point>();
  return (x) => {
    const y = 40 * Math.floor(r() * 3);
    const key = `${x},${y}`;
    let p = kept.get(key);
    if (p === undefined) kept.set(key, (p = { x, y }));
    const pick = r();
    return pick < 0.8 ? p : pick < 0.9 ? { ...p } : { x, y: y + 3e-7 };
  };
}

/** This function makes routes through `RUN`, some of them in reverse, with the place of the run in each route. */
function routesThrough(r: () => number, count: number): { readonly routes: Route[]; readonly places: RunPlace[] } {
  const point = poolOf(r);
  const routes: Route[] = [];
  const places: RunPlace[] = [];
  for (let i = 0; i < count; i++) {
    const before = Array.from({ length: Math.floor(r() * 7) }, (_, k) => point(-100 * (k + 1))).reverse();
    const after = Array.from({ length: Math.floor(r() * 7) }, (_, k) => point(200 + 100 * k));
    const p = [...before, ...RUN, ...after];
    const reversed = r() < 0.5;
    routes.push({ edge: `e${i}`, points: reversed ? [...p].reverse() : p });
    places.push(runPlace(before.length, reversed));
  }
  return { routes, places };
}

describe("RouteTails", () => {
  it("gives the count of the common point objects of each pair of places, as a walk gives it", () => {
    const r = rng(3);
    let long = 0;
    for (let t = 0; t < 40; t++) {
      const { routes } = routesThrough(r, 4);
      const tails = new RouteTails(routes);
      const sides = routes.flatMap((route) => [false, true].map((reversed) => ({ route, reversed, p: reversed ? [...route.points].reverse() : route.points })));
      for (const a of sides)
        for (const b of sides)
          for (let i = 0; i <= a.p.length; i++)
            for (let j = 0; j <= b.p.length; j++) {
              let n = 0;
              while (i + n < a.p.length && j + n < b.p.length && a.p[i + n] === b.p[j + n]) n++;
              if (n >= 4) long++;
              const got = tails.common(tails.place(a.route, i, a.reversed), tails.place(b.route, j, b.reversed));
              if (got !== n) expect({ i, j, got }).toEqual({ i, j, got: n });
            }
    }
    expect(long).toBeGreaterThan(1000);
  });

  it("gives the count for long routes, with pieces of 512 points and a large table of names", () => {
    const main = Array.from({ length: 1500 }, (_, i) => ({ x: 10 * i, y: 0 }));
    // Each route holds the points of `main`, with one other point at `cut`.
    const cuts = [1, 700, 1000, 1499];
    const routes = cuts.map((cut, k): Route => ({ edge: `e${k}`, points: main.map((p, i) => (i === cut ? { x: p.x, y: k + 1 } : p)) }));
    const tails = new RouteTails(routes);
    for (const from of [0, 1, 2, 63, 188, 701, 987, 1001, 1492, 1500])
      routes.forEach((a, j) =>
        routes.forEach((b, k) => {
          const parts = j === k ? [] : [cuts[j]!, cuts[k]!].filter((c) => c >= from);
          const want = Math.min(1500, ...parts) - from;
          expect(tails.common(tails.place(a, from, false), tails.place(b, from, false))).toBe(want);
          // In reverse, the place `1500 - from` holds the point `from - 1`, so the walk goes down to a cut.
          const back = j === k ? [] : [cuts[j]!, cuts[k]!].filter((c) => c < from);
          expect(tails.common(tails.place(a, 1500 - from, true), tails.place(b, 1500 - from, true))).toBe(from - 1 - Math.max(-1, ...back));
        }),
      );
  });

  it("tells a route that comes back to a point, and a route that is not in the table", () => {
    const line: Route = { edge: "line", points: RUN };
    const back: Route = { edge: "back", points: [...RUN, { x: 50, y: 40 }, { x: 50 + 1e-7, y: 0 }] };
    const tails = new RouteTails([line, back]);
    expect([tails.simple(line), tails.simple(back), tails.simple({ ...line })]).toEqual([true, false, false]);
    expect(tails.reverse(line)).toEqual([...RUN].reverse());
    expect(tails.reverse(line)).toBe(tails.reverse(line));
  });
});

describe("laneRelation with a table", () => {
  it("gives the values and the work steps of byRun and byBundle for each pair", () => {
    const r = rng(7);
    for (let t = 0; t < 60; t++) {
      const { routes } = routesThrough(r, 8 + Math.floor(r() * 8));
      const { placed } = placeRoutes(RUN, routes);
      expect(placed).toHaveLength(routes.length);
      const tails = new RouteTails(routes, 8);
      for (const [order, compare] of [
        ["run", byRun],
        ["bundle", byBundle],
      ] as const) {
        const relation = laneRelation(placed, order, tails);
        const read = (f: (i: number, j: number) => number): unknown[] =>
          placed.flatMap((_, i) =>
            placed.map((__, j) => {
              const from = WORK.lane;
              const value = f(i, j);
              return [value, WORK.lane - from];
            }),
          );
        expect(read(relation)).toEqual(read((i, j) => compare(placed[i]!, placed[j]!)));
      }
    }
  });

  // The gate of the gain: 64 lanes go on together for 1 000 points past each end. A walk reads all these points for each pair.
  it("does not read the common points of two lanes", () => {
    const COMMON = 1000;
    const before = Array.from({ length: COMMON }, (_, k) => ({ x: -10 * (COMMON - k), y: 0 }));
    const after = Array.from({ length: COMMON }, (_, k) => ({ x: 110 + 10 * k, y: 0 }));
    const routes: Route[] = Array.from({ length: 64 }, (_, i) => ({ edge: `e${i}`, points: [{ x: -11_000, y: i }, ...before, ...RUN, ...after, { x: 12_000, y: -i }] }));
    const tails = new RouteTails(routes);
    let reads = 0;
    const counted = placeRoutes(RUN, routes).placed.map((l): PlacedRoute => ({ ...l, p: new Proxy(l.p, { get: (p, key) => (reads++, Reflect.get(p, key) as unknown) }) }));
    const pairs = 200;
    const run = (relation: (i: number, j: number) => number): number => {
      reads = 0;
      for (let k = 0; k < pairs; k++) relation(k % 64, (k * 7 + 1) % 64);
      return reads / pairs;
    };
    expect(run(laneRelation(counted, "bundle"))).toBeGreaterThan(COMMON);
    expect(run(laneRelation(counted, "bundle", tails))).toBeLessThan(16);
  });
});

describe("placeRoutes", () => {
  it("asks for the reverse of a route only when the route goes against the run, and gives the same places with a kept list", () => {
    const { routes, places } = routesThrough(rng(11), 40);
    const kept = new Map(routes.map((r) => [r, [...r.points].reverse()]));
    const asked: Route[] = [];
    const own = (r: Route): readonly Point[] => (asked.push(r), kept.get(r)!);
    expect(placeRoutes(RUN, routes, own)).toEqual(placeRoutes(RUN, routes));
    expect(asked).toEqual(routes.filter((_, i) => places[i]! % 2 !== 0));
    expect(asked.length).toBeGreaterThan(0);
  });
});

describe("placeHolders", () => {
  it("gives the places and the steps of placeRoutes for the routes that hold the run, and nothing for the other routes", () => {
    const r = rng(13);
    for (let t = 0; t < 50; t++) {
      const { routes } = routesThrough(r, 6);
      const lost: Route = { edge: "lost", points: [RUN[0]!, RUN[2]!, { x: 500, y: 500 }] };
      const tails = new RouteTails([lost, ...routes]);
      let from = WORK.lane;
      const want = placeRoutes(RUN, routes).placed;
      const steps = WORK.lane - from;
      from = WORK.lane;
      expect(placeHolders(RUN, [...routes.slice(0, 2), lost, ...routes.slice(2)], tails)).toEqual(want);
      expect(WORK.lane - from).toBe(steps);
      from = WORK.lane;
      expect(placeHolders(RUN, [routes[0]!, lost], tails)).toBeUndefined();
      expect(WORK.lane).toBe(from);
    }
  });
});

describe("placeKnown", () => {
  it("gives the result of placeRoutes for the true places and for wrong places", () => {
    const r = rng(9);
    for (let t = 0; t < 50; t++) {
      const { routes, places } = routesThrough(r, 6);
      const lost: Route = { edge: "lost", points: [RUN[0]!, RUN[2]!] };
      const twice: Route = { edge: "twice", points: [...RUN, { x: 100, y: 40 }, { x: 0, y: 40 }, ...RUN] };
      const all = [...routes, lost, twice];
      const known = [...places, runPlace(0, false), runPlace(5, false)];
      const tails = new RouteTails(all);
      const want = placeRoutes(RUN, all);
      expect(placeKnown(RUN, all, known, tails)).toEqual(want);
      expect(placeKnown(RUN, all, known.map((x) => runPlace((x >> 1) + 1, x % 2 === 0)), tails)).toEqual(want);
    }
  });
});

describe("mergeSort in one buffer", () => {
  /** The merge sort of before the buffer, with a new list for each half. */
  function halves<T>(list: readonly T[], compare: (a: T, b: T) => number): T[] {
    if (list.length < 2) return [...list];
    const mid = list.length >> 1;
    const left = halves(list.slice(0, mid), compare);
    const right = halves(list.slice(mid), compare);
    const out: T[] = [];
    let i = 0;
    let j = 0;
    while (i < left.length && j < right.length) out.push(compare(left[i]!, right[j]!) > 0 ? right[j++]! : left[i++]!);
    return [...out, ...left.slice(i), ...right.slice(j)];
  }

  it("asks for the same pairs in the same order as the sort with new lists, also for a relation with cycles", () => {
    const r = rng(21);
    for (let t = 0; t < 300; t++) {
      const n = Math.floor(r() * 40);
      const side = Array.from({ length: n * n }, () => Math.floor(r() * 3) - 1);
      const list = Array.from({ length: n }, (_, i) => i);
      const traced = (sort: typeof halves): { order: number[]; pairs: number[] } => {
        const pairs: number[] = [];
        return { order: sort(list, (a, b) => (pairs.push(a * n + b), side[a * n + b]!)), pairs };
      };
      expect(traced(mergeSort)).toEqual(traced(halves));
    }
  });
});

describe("the router shared with the table", () => {
  it.each([1, 2, 3])("gives each run the lane order of the walk, on the board of seed %i", (seed) => {
    const graph = makeFixture({ name: "lane-walk", kind: "clustered", nodes: 40, edgesPerNode: 40, seed });
    for (const options of [{}, { merge: "snell" }, { passes: 2 }] as const) {
      const router = sharedRouter({ name: "shared", ...options });
      const table = router.route(graph);
      let runs = 0;
      // With an observer, the sort walks the common points of each pair.
      observeLanes((start) => {
        if (start.length >= 64) runs++;
      });
      try {
        expect(router.route(graph)).toEqual(table);
      } finally {
        observeLanes(undefined);
      }
      expect(runs).toBeGreaterThan(5);
    }
  });
});

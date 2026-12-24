import { describe, expect, it } from "vitest";
import type { Graph, Level, Result, Route } from "../../model.ts";
import { polylineLength, type Point } from "../../geom.ts";
import { segmentsOf } from "../../segments.ts";
import { curvatureExtrema } from "./curves.ts";
import { lanesOnlyThrough, lanesThrough, openGapsArea, openLanes } from "./lanes.ts";
import { hotSpots, inkFloor, inkOverFloor, legAlignment, monotoneShare, networkLoops } from "./network.ts";
import { badgeOverlaps, thinLanes, wideLinkGrowth } from "./zoom.ts";

const p = (x: number, y: number): Point => ({ x, y });
const route = (edge: string, ...points: Point[]): Route => ({ edge, points }) as Route;

/** This function gives a result where the routes with the same points are one run. */
function withRuns(routes: readonly Route[]): Result {
  const groups = new Map<string, Route[]>();
  for (const r of routes) {
    const key = JSON.stringify(r.points);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const runs = [...groups.values()].filter((g) => g.length > 1).map((g, i) => ({ id: `run${i}`, key: `run${i}`, points: g[0]!.points, edges: g.map((r) => r.edge) }));
  return { routes, runs };
}

describe("the ink floor (W1)", () => {
  it("gives the length of one line, and half of the sum of the growth for a star", () => {
    expect(inkFloor([route("a", p(0, 0), p(30, 40))])).toBeCloseTo(50, 9);
    // Three corners of a triangle with the side 10. The discs touch at a radius of 5, so the floor is 15. The shortest tree is 17.32.
    const h = (10 * Math.sqrt(3)) / 2;
    expect(inkFloor([route("a", p(0, 0), p(10, 0)), route("b", p(0, 0), p(5, h))])).toBeCloseTo(15, 9);
    // Two pairs that are far apart add their lengths.
    expect(inkFloor([route("a", p(0, 0), p(10, 0)), route("b", p(0, 1000), p(10, 1000))])).toBeCloseTo(20, 9);
  });

  it("stays at or below the ink of a drawing that shares its trunk", () => {
    // Four lines from the left to the right with one trunk between x = 10 and x = 90.
    const routes = [0, 1, 2, 3].map((i) => route(`e${i}`, p(0, i * 4), p(10, 6), p(90, 6), p(100, i * 4)));
    const ratio = inkOverFloor(routes)!;
    expect(ratio).toBeGreaterThanOrEqual(1);
    expect(ratio).toBeLessThan(1.5);
    // The same pairs with no trunk use more ink over the same floor.
    expect(inkOverFloor(routes.map((r) => route(r.edge, r.points[0]!, r.points[3]!)))!).toBeGreaterThan(ratio * 1.8);
  });

  it("has no value without a line or above the limit of the ends", () => {
    expect(inkOverFloor([])).toBeUndefined();
    expect(inkFloor([route("a", p(0, 0), p(1, 0))], 1)).toBeUndefined();
  });
});

describe("the ink hot spots (W5)", () => {
  it("gives 1 for straight lines, and more for a detour through one full cell", () => {
    const straight = [0, 1, 2, 3].map((i) => route(`e${i}`, p(0, i * 100 + 5), p(400, i * 100 + 5)));
    expect(hotSpots(straight, 10)).toBeCloseTo(1, 9);
    const zigzag = route("z", ...Array.from({ length: 41 }, (_, i) => p(i, i % 2 === 0 ? 0 : 39)));
    expect(hotSpots([zigzag], 10)!).toBeGreaterThan(20);
    expect(hotSpots([], 10)).toBeUndefined();
  });
});

describe("the monotone share (W6)", () => {
  it("counts a step back, but not in a plug stub", () => {
    const good = route("a", p(0, 0), p(50, 0), p(50, 50), p(100, 50));
    const back = route("b", p(0, 0), p(10, 0), p(10, -30), p(90, -30), p(90, 50), p(100, 50));
    const stub = route("c", p(0, 0), p(-8, 0), p(-8, 50), p(100, 50), p(100, 40));
    expect(monotoneShare([good])).toBe(1);
    expect(monotoneShare([back])).toBe(0);
    expect(monotoneShare([stub])).toBe(1);
    expect(monotoneShare([good, back])).toBe(0.5);
    expect(monotoneShare([])).toBe(1);
  });
});

describe("the alignment of the legs (P3)", () => {
  it("is small when many legs lie on one line", () => {
    const aligned = [0, 1, 2, 3].map((i) => route(`e${i}`, p(i * 100, 50), p(i * 100 + 40, 50)));
    const spread = [0, 1, 2, 3].map((i) => route(`e${i}`, p(i * 100, i * 20), p(i * 100 + 40, i * 20)));
    expect(legAlignment(aligned)).toBe(0.25);
    expect(legAlignment(spread)).toBe(1);
    expect(legAlignment([route("d", p(0, 0), p(30, 30))])).toBeUndefined();
  });
});

describe("the network of the shared segments", () => {
  /** Two routes on each side of a ring, so each piece of the ring is a shared segment. */
  const ring = [
    route("a", p(0, 0), p(100, 0), p(100, 100)),
    route("b", p(0, 0), p(100, 0), p(100, 100)),
    route("c", p(0, 0), p(0, 100), p(100, 100)),
    route("d", p(0, 0), p(0, 100), p(100, 100)),
  ];

  it("counts the loops and the length on a loop (P2)", () => {
    expect(networkLoops(segmentsOf(withRuns(ring)))).toEqual({ loops: 1, tolerance: 1 });
    expect(networkLoops(segmentsOf(withRuns(ring.slice(0, 2))))).toEqual({ loops: 0, tolerance: 0 });
    // A tail of 200 units on the ring of 400 units is a bridge.
    const tail = ["e", "f"].map((e) => route(e, p(100, 100), p(300, 100)));
    const t = networkLoops(segmentsOf(withRuns([...ring, ...tail])))!;
    expect(t.loops).toBe(1);
    expect(t.tolerance).toBeCloseTo(400 / 600, 9);
    expect(networkLoops(segmentsOf(withRuns(ring.slice(0, 1))))).toBeUndefined();
  });

  it("counts the badges that overlap (P1)", () => {
    const at = (x: number, e: string): Route[] => [route(`${e}1`, p(x, 0), p(x, 100)), route(`${e}2`, p(x, 0), p(x, 100))];
    expect(badgeOverlaps(segmentsOf(withRuns([...at(0, "a"), ...at(10, "b")])))).toBe(1);
    expect(badgeOverlaps(segmentsOf(withRuns([...at(0, "a"), ...at(40, "b")])))).toBe(0);
    expect(badgeOverlaps(segmentsOf(withRuns(at(0, "a"))))).toBeUndefined();
  });
});

describe("the zoom levels", () => {
  /** This function gives a level with `n` items of the side `side`, and links with the counts `counts`. */
  const level = (n: number, side: number, counts: readonly number[]): Level =>
    ({
      items: Array.from({ length: n }, (_, i) => ({ id: `i${i}`, box: { x: i * 2 * side, y: 0, w: side, h: side }, nodes: [] })),
      links: counts.map((count, i) => ({ id: `l${i}`, count, points: [], edges: [] })),
    }) as unknown as Level;

  it("gives the share of the wide links with lanes below one pixel (W7)", () => {
    // `itemAt` is 120. A side of 1200 gives a scale of 0.1, so a lane of 4 units has 0.4 pixels. A side of 240 gives 2 pixels.
    const levels = [level(1, 5000, [9]), level(4, 1200, [3, 2, 2, 1]), level(9, 240, [2]), level(40, 60, [2, 2, 2])];
    expect(thinLanes(levels)).toBe(0.75);
    expect(thinLanes(levels, { width: 20 })).toBe(0);
    expect(thinLanes([level(1, 100, [4]), level(5, 10, [2])])).toBeUndefined();
  });

  it("gives the growth of the wide links against the items (P4)", () => {
    expect(wideLinkGrowth([level(2, 10, [2, 2]), level(4, 10, [2, 2, 2, 2])])).toBeCloseTo(1, 9);
    expect(wideLinkGrowth([level(2, 10, [2, 2]), level(4, 10, [2, 2, 1, 1])])).toBeCloseTo(0, 9);
    expect(wideLinkGrowth([level(2, 10, [1]), level(4, 10, [2])])).toBeUndefined();
  });
});

describe("the curvature extrema (C11)", () => {
  const sample = (n: number, f: (t: number) => Point): Point[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));

  it("gives 0 for a line and an arc, 1 for the vertex of a parabola, and counts a change of side", () => {
    expect(curvatureExtrema([p(0, 0), p(10, 0), p(20, 0)])).toBe(0);
    expect(curvatureExtrema(sample(64, (t) => p(50 * Math.cos(t * 2), 50 * Math.sin(t * 2))))).toBe(0);
    expect(curvatureExtrema(sample(64, (t) => p(100 * (t - 0.5), 400 * (t - 0.5) ** 2)))).toBe(1);
    // One period of a sine has two extrema of the curvature and one change of side.
    expect(curvatureExtrema(sample(128, (t) => p(200 * t, 20 * Math.sin(t * 2 * Math.PI))))).toBe(3);
  });
});

describe("the lanes and the room (M1 and M4)", () => {
  const box = (id: string, x: number, y: number, w: number, h: number): Graph["nodes"][number] => ({ id, box: { x, y, w, h } }) as Graph["nodes"][number];

  it("counts only the edges that the lanes push into a box", () => {
    // Eight routes on one line at 2 units above the box `m`. The lanes open to 14 units on each side, so some go into the box.
    const ends = { source: { node: "s" }, target: { node: "t" } };
    const graph = {
      nodes: [box("m", 40, 2, 120, 60), box("s", -40, -20, 40, 80), box("t", 200, -20, 40, 80)],
      edges: ["x", ...Array.from({ length: 8 }, (_, i) => `e${i}`)].map((id) => ({ id, ...ends })),
      ports: [],
    } as unknown as Graph;
    const routes = Array.from({ length: 8 }, (_, i) => route(`e${i}`, p(0, i), p(20, 0), p(180, 0), p(200, i)));
    const run = { id: "run", key: "run", points: [p(20, 0), p(180, 0)], edges: routes.map((r) => r.edge) };
    const open = openLanes({ routes, runs: [run] });
    expect(lanesOnlyThrough(graph, open, routes)).toBe(lanesThrough(graph, open));
    expect(lanesOnlyThrough(graph, open, routes)).toBeGreaterThan(0);
    // A route that is itself through the box counts in M4 and not in this count.
    const through = [route("x", p(0, 30), p(200, 30))];
    const own = openLanes(withRuns(through));
    expect(lanesThrough(graph, own)).toBe(1);
    expect(lanesOnlyThrough(graph, own, through)).toBe(0);
  });

  it("opens a gap to the lanes of its routes, and keeps a gap without a route", () => {
    const graph = { nodes: [box("a", 0, 0, 100, 100), box("b", 110, 0, 100, 100)], edges: [], ports: [] } as unknown as Graph;
    expect(openGapsArea(graph, [])).toBe(1);
    // Six routes along the gap of 10 units need 8 + 6 · 4 = 32 units, so the board of 210 units grows by 22.
    const routes = Array.from({ length: 6 }, (_, i) => route(`e${i}`, p(105, -20), p(105, 120)));
    expect(polylineLength(routes[0]!.points)).toBe(140);
    expect(openGapsArea(graph, routes)).toBeCloseTo(232 / 210, 9);
  });
});

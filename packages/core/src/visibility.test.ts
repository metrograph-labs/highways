import { describe, expect, it } from "vitest";
import { rng } from "./fixtures.ts";
import { dist, type Point } from "./geom.ts";
import type { Node } from "./model.ts";
import { STAMP_END, STAMPS } from "./stamps.ts";
import { CornerGraph, LATTICE_BOX_POINTS, LATTICE_POINTS, latticeSpacing, Obstacles, SoftGraph, type CornerGraphOptions, type Terminal } from "./visibility.ts";
import { WORK } from "./work.ts";

/** Two path costs within this distance tie, as in `visibility.ts`. The test of the record `route-tie` reads the value in the source. */
const TIE = 1e-9;

/** This function makes a board of `count` random boxes in a square of side `side`. A second group far away makes the corner buckets sparse. */
function board(seed: number, count: number, side: number, far = 0): Node[] {
  const random = rng(seed);
  const nodes: Node[] = [];
  for (let i = 0; i < count; i++) {
    const dx = far > 0 && i % 2 === 1 ? far : 0;
    nodes.push({ id: `n${i}`, box: { x: dx + random() * side, y: random() * side, w: 20 + random() * 60, h: 20 + random() * 60 } });
  }
  return nodes;
}

/** This function gives a random point near the boxes. When `obstacles` is given, the point is out of each box, made larger by `pad`. */
function pointOf(random: () => number, nodes: readonly Node[], obstacles?: Obstacles, pad = 0): Point {
  for (;;) {
    const n = nodes[Math.floor(random() * nodes.length)]!;
    const p = { x: n.box.x - 40 + random() * (n.box.w + 80), y: n.box.y - 40 + random() * (n.box.h + 80) };
    if (!obstacles?.inside(p, pad)) return p;
  }
}

/** This function gives the connected part of each corner, from the public links of the graph. */
function partsOf(graph: CornerGraph): Int32Array {
  const part = new Int32Array(graph.points.length).fill(-1);
  let count = 0;
  for (let i = 0; i < part.length; i++) {
    if (part[i] !== -1) continue;
    const stack = [i];
    part[i] = count;
    while (stack.length > 0) for (const j of graph.neighbours(stack.pop()!)) if (part[j] === -1) (part[j] = count), stack.push(j);
    count++;
  }
  return part;
}

/**
 * This function is the reference search: the A* search of version 0.10.0, with a heap that keeps a second entry when a cost goes down.
 * It gives the path, the start and goal indices, the cost and the work, or `skip` when an end sees no corner with the clearance.
 */
function referenceSearch(
  graph: CornerGraph,
  part: Int32Array,
  from: readonly Terminal[],
  to: readonly Terminal[],
  count: number,
  cost?: (i: number, j: number, d: number) => number,
  floor = 1,
): { points: Point[]; from: number; to: number; cost: number; settled: number } | undefined | "skip" {
  const points = graph.points;
  const goal = new Map<number, number>();
  const goalOf = new Map<number, number>();
  for (let k = 0; k < to.length; k++) {
    const ends = graph.nearestVisible(to[k]!.point, count);
    if (ends.length === 0) return "skip";
    for (const j of ends) {
      const tail = dist(points[j]!, to[k]!.point) + to[k]!.cost;
      const now = goal.get(j);
      if (now === undefined || tail < now) {
        goal.set(j, tail);
        goalOf.set(j, k);
      }
    }
  }
  const starts = from.map((a) => graph.nearestVisible(a.point, count));
  if (starts.some((s) => s.length === 0)) return "skip";
  const goals = new Set([...goal.keys()].map((j) => part[j]!));
  if (!starts.some((s) => s.some((j) => goals.has(part[j]!)))) return undefined;
  const G = new Map<number, number>();
  const parentOf = new Map<number, number>();
  const closed = new Set<number>();
  const heap: [number, number][] = [];
  const better = (a: [number, number], b: [number, number]): boolean => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  const pop = (): [number, number] => {
    let m = 0;
    for (let i = 1; i < heap.length; i++) if (better(heap[i]!, heap[m]!)) m = i;
    return heap.splice(m, 1)[0]!;
  };
  const estimate = (p: Point): number => floor * Math.min(...to.map((b) => dist(p, b.point)));
  const relax = (j: number, g: number, parent: number): void => {
    if (closed.has(j)) return;
    if (G.has(j) && G.get(j)! <= g) return;
    G.set(j, g);
    parentOf.set(j, parent);
    heap.push([g + estimate(points[j]!), j]);
  };
  from.forEach((a, i) => {
    for (const j of starts[i]!) relax(j, a.cost + dist(a.point, points[j]!), -1 - i);
  });
  let best = Infinity;
  let bestEnd = -1;
  let settled = 0;
  while (heap.length > 0) {
    let top = heap[0]!;
    for (const e of heap) if (better(e, top)) top = e;
    if (cost ? top[0] > best + TIE : top[0] >= best) break;
    const i = pop()[1];
    if (closed.has(i)) continue;
    closed.add(i);
    const adj = graph.neighbours(i);
    settled += 1 + adj.length;
    const gi = G.get(i)!;
    const tail = goal.get(i);
    if (tail !== undefined && gi + tail < best) {
      best = gi + tail;
      bestEnd = i;
    }
    for (const j of adj) {
      if (closed.has(j)) continue;
      const d = dist(points[i]!, points[j]!);
      relax(j, gi + (cost ? cost(i, j, d) : d), i);
    }
  }
  if (bestEnd < 0) return undefined;
  /** The walk back of a search with a cost function: the goal corner of the longest last leg within the limit, then the corner that turns most to one side. */
  const tieWalk = (): { points: Point[]; from: number; to: number; cost: number; settled: number } => {
    const limit = best + TIE;
    const near = <T extends { readonly i: number; readonly score: number }>(all: readonly T[]): T | undefined => {
      let pick: T | undefined;
      let top = -Infinity;
      for (const c of all) {
        if (c.score <= top + TIE && !(c.score >= top - TIE && c.i < pick!.i)) continue;
        if (c.score > top + TIE) top = c.score;
        pick = c;
      }
      return pick;
    };
    const ends = [...goal].filter(([j, tail]) => closed.has(j) && G.get(j)! + tail <= limit).map(([j, tail]) => ({ i: j, score: tail }));
    const last = near(ends)!;
    const to0 = goalOf.get(last.i)!;
    const back: Point[] = [to[to0]!.point];
    let at = last.i;
    let rest = last.score;
    for (;;) {
      const here = points[at]!;
      back.push(here);
      const first = from.findIndex((a, f) => a.cost + dist(a.point, here) + rest <= limit && starts[f]!.includes(at));
      if (first >= 0) return { points: [...back, from[first]!.point].reverse(), from: first, to: to0, cost: best, settled };
      const adj = graph.neighbours(at);
      settled += 1 + adj.length;
      const after = back[back.length - 2]!;
      const leg = dist(here, after) || 1;
      const found = near(
        [...adj].flatMap((i) => {
          if (!closed.has(i) || G.get(i)! >= G.get(at)!) return [];
          const p = points[i]!;
          const d = dist(p, here);
          const step = cost!(i, at, d);
          if (G.get(i)! + step + rest > limit) return [];
          return [{ i, step, score: d > 0 ? ((here.y - p.y) * (after.x - here.x) - (here.x - p.x) * (after.y - here.y)) / (d * leg) : 0 }];
        }),
      );
      const parent = parentOf.get(at)!;
      if (found === undefined && parent < 0) return { points: [...back, from[-1 - parent]!.point].reverse(), from: -1 - parent, to: to0, cost: best, settled };
      rest += found?.step ?? G.get(at)! - G.get(parent)!;
      at = found?.i ?? parent;
    }
  };
  const k = goalOf.get(bestEnd)!;
  const out: Point[] = [to[k]!.point];
  if (cost) return tieWalk();
  for (let i = bestEnd; ; i = parentOf.get(i)!) {
    out.push(points[i]!);
    if (parentOf.get(i)! < 0) {
      const f = -1 - parentOf.get(i)!;
      out.push(from[f]!.point);
      return { points: out.reverse(), from: f, to: k, cost: best, settled };
    }
  }
}

/** The boards of the test: the seed, the number of boxes, the side of the square, the offset of the far group and the options of the graph. */
const BOARDS: readonly [number, number, number, number, CornerGraphOptions][] = [
  [1, 30, 600, 0, { margin: 5, k: 8, cones: true }],
  [2, 60, 900, 0, { margin: 20, k: 8 }],
  [3, 40, 500, 0, { margin: 10, k: 4, cones: true, lattice: 0 }],
  [4, 24, 400, 2_000_000, { margin: 8, k: 6, lattice: 0 }],
];

describe("the containment test of the obstacles", () => {
  it("counts the pad of a box in the next bucket of the grid", () => {
    // The cell size is 80. The box ends at x = 80, so its buckets do not hold a point at x = 82.
    const box = { id: "a", box: { x: 0, y: 0, w: 80, h: 80 } };
    const obstacles = new Obstacles([box], 80);
    for (const x of [-3, 82, 159, 161]) expect([x, obstacles.inside({ x, y: 40 }, 4)]).toEqual([x, x > -4 && x < 84]);
    for (const y of [-3, 82, 159, 161]) expect([y, obstacles.inside({ x: 40, y }, 4)]).toEqual([y, y > -4 && y < 84]);
    expect(obstacles.inside({ x: 82, y: 40 }, 4, box)).toBe(false);
  });

  it.each([-2, 0, 1, 7, 60])("gives the answer of a test of each box, with the pad %s", (pad) => {
    const nodes = board(11, 60, 900);
    const obstacles = new Obstacles(nodes, 100);
    const random = rng(12);
    let hits = 0;
    for (let i = 0; i < 4000; i++) {
      const p = { x: random() * 1000 - 20, y: random() * 1000 - 20 };
      const slow = nodes.some(({ box: b }) => p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad);
      if (slow) hits++;
      expect(obstacles.inside(p, pad)).toBe(slow);
    }
    expect(hits).toBeGreaterThan(100);
  });
});

describe("the test for a box that a path does not know", () => {
  it("gives the answer of `through` with the known boxes left out", () => {
    const nodes = board(21, 60, 900);
    const obstacles = new Obstacles(nodes, 100);
    const random = rng(22);
    const count = { yes: 0, no: 0 };
    for (let i = 0; i < 2000; i++) {
      const a = pointOf(random, nodes);
      const b = pointOf(random, nodes);
      const hits: Node[] = [];
      obstacles.through(a, b, (n) => hits.push(n));
      // In half of the cases, each box of the segment is known. In the others, a random part is known.
      const known = new Set(hits.filter(() => i % 2 === 0 || random() < 0.5));
      const want = hits.some((n) => !known.has(n));
      expect(obstacles.throughOther(a, b, (n) => known.has(n))).toBe(want);
      count[want ? "yes" : "no"]++;
    }
    expect(Math.min(count.yes, count.no)).toBeGreaterThan(200);
  });
});

describe("the search of the corner graph (SEARCH-SPEED)", () => {
  for (const [seed, count, side, far, options] of BOARDS) {
    const nodes = board(seed, count, side, far);
    const obstacles = new Obstacles(nodes, 180);
    const graph = new CornerGraph(nodes, obstacles, options);
    const part = partsOf(graph);
    const pad = options.margin / 2;

    it(`gives the paths and the work of the reference search on board ${seed}`, () => {
      const random = rng(100 + seed);
      const cost = (i: number, j: number, d: number): number => d * (1 + ((i * 7 + j * 13) % 5) / 4);
      let compared = 0;
      for (let q = 0; q < 60; q++) {
        const a = pointOf(random, nodes);
        const b = pointOf(random, nodes);
        if (obstacles.clear(a, b, pad)) continue;
        const withCost = q % 2 === 1;
        const ref = withCost
          ? referenceSearch(graph, part, [{ point: a, cost: 0 }], [{ point: b, cost: 0 }], 2 * options.k, cost, 1)
          : referenceSearch(graph, part, [{ point: a, cost: 0 }], [{ point: b, cost: 0 }], 2 * options.k);
        if (ref === "skip") continue;
        const before = WORK.corner;
        const got = withCost ? graph.path(a, b, cost, 1) : graph.path(a, b);
        expect(got).toEqual(ref?.points);
        expect(WORK.corner - before).toBe(ref?.settled ?? 0);
        compared++;
      }
      expect(compared).toBeGreaterThan(10);
    });

    it(`gives the paths among several points of the reference search on board ${seed}`, () => {
      const random = rng(200 + seed);
      let compared = 0;
      for (let q = 0; q < 30; q++) {
        const from = [0, 1, 2].map((): Terminal => ({ point: pointOf(random, nodes, obstacles, pad), cost: random() * 50 }));
        const to = [0, 1].map((): Terminal => ({ point: pointOf(random, nodes, obstacles, pad), cost: random() * 50 }));
        const ref = referenceSearch(graph, part, from, to, options.k);
        if (ref === "skip") continue;
        const before = WORK.corner;
        const got = graph.pathAmong(from, to);
        expect(WORK.corner - before).toBe(ref?.settled ?? 0);
        // A straight line can replace the found path, so the test compares the found path only when the method kept it.
        if (got !== undefined && got.points.length > 2) expect(got).toEqual({ points: ref!.points, from: ref!.from, to: ref!.to, cost: ref!.cost });
        compared++;
      }
      expect(compared).toBeGreaterThan(5);
    });

    it(`gives the visible corners nearest first on board ${seed}`, () => {
      const random = rng(300 + seed);
      let size = 0;
      for (const n of nodes) size += (n.box.w + n.box.h) / 2;
      const cell = Math.max(1, size / nodes.length + 2 * options.margin);
      for (let q = 0; q < 40; q++) {
        const p = pointOf(random, nodes);
        const order = graph.points
          .map((c, j) => ({ j, d: dist(p, c) }))
          .filter((e) => e.d <= 8 * cell)
          .sort((u, v) => u.d - v.d || u.j - v.j);
        const want = order.filter((e) => obstacles.clear(p, graph.points[e.j]!, pad)).slice(0, options.k).map((e) => e.j);
        expect(graph.nearestVisible(p, options.k)).toEqual(want);
      }
    });
  }
});

describe("the last leg of a search with a cost function (ROUTE-TIE)", () => {
  it("is the longest last leg of a shortest path, on a board with many ties", () => {
    // The boxes and the ends are on a lattice, so many corners lie on one line and many paths have the same length.
    const nodes: Node[] = [];
    for (let i = 0; i < 48; i++) if (i % 5 !== 2) nodes.push({ id: `n${i}`, box: { x: (i % 8) * 100, y: Math.floor(i / 8) * 100, w: 40 + 20 * (i % 2), h: 40 } });
    const obstacles = new Obstacles(nodes, 180);
    const graph = new CornerGraph(nodes, obstacles, { margin: 10, k: 8, lattice: 0 });
    const part = partsOf(graph);
    const random = rng(500);
    const cost = (_i: number, _j: number, d: number): number => d;
    let compared = 0;
    let longer = 0;
    for (let q = 0; q < 2000; q++) {
      const at = (): Point => ({ x: 10 * Math.floor(random() * 80), y: 10 * Math.floor(random() * 60) });
      const a = at();
      const b = at();
      if (obstacles.inside(a, 5) || obstacles.inside(b, 5) || obstacles.clear(a, b, 5)) continue;
      const ref = referenceSearch(graph, part, [{ point: a, cost: 0 }], [{ point: b, cost: 0 }], 16, cost, 1);
      const plain = graph.path(a, b);
      if (ref === "skip" || plain === undefined) continue;
      const got = graph.path(a, b, cost, 1)!;
      expect(got).toEqual(ref!.points);
      // The two searches give a shortest path. The search with no cost function has no rule for the last leg, so its last leg is never longer.
      const more = dist(got.at(-2)!, got.at(-1)!) - dist(plain.at(-2)!, plain.at(-1)!);
      expect(more).toBeGreaterThan(-2 * TIE);
      if (more > 1) longer++;
      compared++;
    }
    expect(compared).toBeGreaterThan(500);
    expect(longer).toBeGreaterThan(5);
  });
});

describe("the stamps of the search of the corner graph", () => {
  it("gives the paths and the work of the reference search when the stamps start again (limits 1, 2, 3 and 7)", () => {
    // Each graph has the default limit when the test makes it. Thus the lower limits come to a graph that has a stamp above them.
    const made = BOARDS.map(([seed, count, side, far, options]) => {
      const nodes = board(seed, count, side, far);
      const obstacles = new Obstacles(nodes, 180);
      const graph = new CornerGraph(nodes, obstacles, options);
      return { seed, nodes, obstacles, graph, part: partsOf(graph), options };
    });
    const starts = STAMPS.searchStarts;
    const gridStarts = STAMPS.gridStarts;
    let compared = 0;
    try {
      for (const limit of [STAMP_END, 1, 2, 3, 7]) {
        STAMPS.limit = limit;
        for (const { seed, nodes, obstacles, graph, part, options } of made) {
          const random = rng(400 + seed);
          const cost = (i: number, j: number, d: number): number => d * (1 + ((i * 7 + j * 13) % 5) / 4);
          for (let q = 0; q < 40; q++) {
            const a = pointOf(random, nodes);
            const b = pointOf(random, nodes);
            if (obstacles.clear(a, b, options.margin / 2)) continue;
            const withCost = q % 2 === 1;
            // The reference search has its own marks, so the limit does not change its search.
            const ref = withCost
              ? referenceSearch(graph, part, [{ point: a, cost: 0 }], [{ point: b, cost: 0 }], 2 * options.k, cost, 1)
              : referenceSearch(graph, part, [{ point: a, cost: 0 }], [{ point: b, cost: 0 }], 2 * options.k);
            if (ref === "skip") continue;
            const before = WORK.corner;
            const got = withCost ? graph.path(a, b, cost, 1) : graph.path(a, b);
            expect(got, `limit ${limit}, board ${seed}, pair ${q}`).toEqual(ref?.points);
            expect(WORK.corner - before, `limit ${limit}, board ${seed}, pair ${q} (work)`).toBe(ref?.settled ?? 0);
            if (limit !== STAMP_END) compared++;
          }
        }
      }
    } finally {
      STAMPS.limit = STAMP_END;
    }
    expect(compared).toBeGreaterThan(4 * 4 * 5);
    // With the limit 7, a graph starts its stamps again at each seventh search. With the limit 1, it starts them again at each search.
    expect(STAMPS.searchStarts - starts).toBeGreaterThan(compared / 4);
    // The grid of the boxes and the grid of the corners have the same limit.
    expect(STAMPS.gridStarts - gridStarts).toBeGreaterThan(compared);
  });
});

/** This function gives at most `k` points of `points` nearest to `p`, nearest first, and equal distances by index. The point `self` does not count. */
function nearestOf(points: readonly Point[], p: Point, k: number, self = -1): number[] {
  return points
    .map((c, j) => ({ j, d: dist(p, c) }))
    .filter((e) => e.j !== self)
    .sort((u, v) => u.d - v.d || u.j - v.j)
    .slice(0, k)
    .map((e) => e.j);
}

/**
 * This function is the reference search of `SoftGraph`: the graph and the search of version 0.11.0, from the points of the graph.
 * It makes new arrays for each search and calls `cost` for each box of each link that it looks at.
 */
function referenceSoftPath(graph: SoftGraph, nodes: readonly Node[], obstacles: Obstacles, k: number, from: Point, to: Point, cost: (n: Node) => number): Point[] {
  const points = graph.points;
  const links = points.map(() => new Set<number>());
  for (let i = 0; i < points.length; i++)
    for (const j of nearestOf(points, points[i]!, k, i)) {
      links[i]!.add(j);
      links[j]!.add(i);
    }
  const index = new Map(nodes.map((n, i) => [n, i]));
  const boxesOf = (i: number, j: number): number[] => {
    const found: number[] = [];
    obstacles.through(points[Math.min(i, j)]!, points[Math.max(i, j)]!, (n) => found.push(index.get(n)!));
    return found;
  };
  const adj = links.map((s) => [...s].sort((a, b) => a - b));
  const extra = (a: Point, b: Point): number => {
    let c = 0;
    obstacles.through(a, b, (m) => {
      c += cost(m);
    });
    return c;
  };
  let best = dist(from, to) + extra(from, to);
  let bestEnd = -1;
  const goal = new Map<number, number>();
  for (const j of nearestOf(points, to, 2 * k)) goal.set(j, dist(points[j]!, to) + extra(points[j]!, to));
  const g = new Float64Array(points.length).fill(Infinity);
  const parent = new Int32Array(points.length).fill(-1);
  const closed = new Uint8Array(points.length);
  const heap: [number, number][] = [];
  const push = (key: number, j: number): void => {
    heap.push([key, j]);
  };
  const top = (): number => {
    let m = 0;
    for (let q = 1; q < heap.length; q++) if (heap[q]![0] < heap[m]![0] || (heap[q]![0] === heap[m]![0] && heap[q]![1] < heap[m]![1])) m = q;
    return m;
  };
  for (const j of nearestOf(points, from, 2 * k)) {
    const c = dist(from, points[j]!) + extra(from, points[j]!);
    if (c < g[j]!) {
      g[j] = c;
      push(c + dist(points[j]!, to), j);
    }
  }
  while (heap.length > 0) {
    const m = top();
    if (heap[m]![0] >= best) break;
    const i = heap.splice(m, 1)[0]![1];
    if (closed[i] === 1) continue;
    closed[i] = 1;
    const gi = g[i]!;
    const tail = goal.get(i);
    if (tail !== undefined && gi + tail < best) {
      best = gi + tail;
      bestEnd = i;
    }
    for (const j of adj[i]!) {
      if (closed[j] === 1) continue;
      let c = gi + dist(points[i]!, points[j]!);
      for (const b of boxesOf(i, j)) c += cost(nodes[b]!);
      if (c < g[j]!) {
        g[j] = c;
        parent[j] = i;
        push(c + dist(points[j]!, to), j);
      }
    }
  }
  const out: Point[] = [to];
  for (let i = bestEnd; i >= 0; i = parent[i]!) out.push(points[i]!);
  out.push(from);
  return out.reverse();
}

describe("the search of the soft graph (SECTIONS-SLOW)", () => {
  const BOARDS_SOFT: readonly [number, number, number, number][] = [
    [11, 30, 500, 8],
    [12, 50, 700, 6],
    [13, 40, 300, 8],
  ];
  for (const [seed, count, side, k] of BOARDS_SOFT) {
    it(`gives the paths of the reference search on board ${seed}, with a new cost in each search`, () => {
      const nodes = board(seed, count, side);
      const obstacles = new Obstacles(nodes, 180);
      const graph = new SoftGraph(nodes, obstacles, { margin: 5, k });
      const random = rng(400 + seed);
      let through = 0;
      for (let q = 0; q < 40; q++) {
        const s = nodes[Math.floor(random() * nodes.length)]!;
        const t = nodes[Math.floor(random() * nodes.length)]!;
        const a = { x: s.box.x + s.box.w / 2, y: s.box.y + s.box.h / 2 };
        const b = { x: t.box.x + t.box.w / 2, y: t.box.y + t.box.h / 2 };
        // Each search gives the boxes other costs, so a cost that the last search kept does not count.
        const far = 50 + random() * 400;
        const near = new Set(nodes.filter(() => random() < 0.2));
        const cost = (n: Node): number => (n === s || n === t ? 0 : near.has(n) ? far / 7 : far);
        const want = referenceSoftPath(graph, nodes, obstacles, k, a, b, cost);
        if (want.length > 2) through++;
        expect(graph.path(a, b, cost)).toEqual(want);
      }
      expect(through).toBeGreaterThan(10);
    });
  }

  it("gives the paths of the reference search when the stamps start again (limits 1, 2, 3 and 7)", () => {
    const [seed, count, side, k] = BOARDS_SOFT[0]!;
    const nodes = board(seed, count, side);
    const obstacles = new Obstacles(nodes, 180);
    // The graph has the default limit when the test makes it. Thus the lower limits come to a graph that has a stamp above them.
    const graph = new SoftGraph(nodes, obstacles, { margin: 5, k });
    const random = rng(500 + seed);
    const starts = STAMPS.searchStarts;
    let through = 0;
    let searches = 0;
    try {
      for (const limit of [STAMP_END, 1, 2, 3, 7]) {
        STAMPS.limit = limit;
        for (let q = 0; q < 24; q++) {
          const s = nodes[Math.floor(random() * nodes.length)]!;
          const t = nodes[Math.floor(random() * nodes.length)]!;
          const a = { x: s.box.x + s.box.w / 2, y: s.box.y + s.box.h / 2 };
          const b = { x: t.box.x + t.box.w / 2, y: t.box.y + t.box.h / 2 };
          // Each search gives the boxes other costs, so a cost that a search before the new start kept does not count.
          const far = 50 + random() * 400;
          const near = new Set(nodes.filter(() => random() < 0.2));
          const cost = (n: Node): number => (n === s || n === t ? 0 : near.has(n) ? far / 7 : far);
          // The reference search makes new arrays for each search, so the limit does not change its search.
          const want = referenceSoftPath(graph, nodes, obstacles, k, a, b, cost);
          expect(graph.path(a, b, cost), `limit ${limit}, pair ${q}`).toEqual(want);
          if (limit !== STAMP_END) {
            searches++;
            if (want.length > 2) through++;
          }
        }
      }
    } finally {
      STAMPS.limit = STAMP_END;
    }
    expect(through).toBeGreaterThan(20);
    // The graph starts its stamps again at each search with the limit 1, and at each second, third and seventh search with the other limits.
    expect(STAMPS.searchStarts - starts).toBe(24 + 12 + 8 + 3);
    expect(searches).toBe(4 * 24);
  });
});

describe("the limit of the lattice (LATTICE-LIMIT)", () => {
  const limitOf = (boxes: number): number => LATTICE_POINTS + LATTICE_BOX_POINTS * boxes;
  /** A board of boxes in rows with a gap of `gap` px between two boxes, as the room rule `lines` makes on a dense board. */
  const wide = (rows: number, gap: number): Node[] =>
    Array.from({ length: rows * rows }, (_, i) => ({ id: `n${i}`, box: { x: (i % rows) * (100 + gap), y: Math.floor(i / rows) * (40 + gap), w: 100, h: 40 } }));

  it("keeps the spacing of a board within the limit, also at the limit", () => {
    expect(latticeSpacing(300, 9000, 9000, 150)).toBe(300);
    const side = 300 * (Math.sqrt(limitOf(0)) - 2.5);
    expect(latticeSpacing(300, side - 1, side - 1, 0)).toBe(300);
    expect(latticeSpacing(300, side + 1, side + 1, 0)).toBeGreaterThan(300);
  });

  it("gives a lattice within the limit, and near to it, on each shape of a large board", () => {
    for (const [w, h] of [[300_000, 300_000], [3e9, 10], [10, 3e9], [1e12, 1e12], [2_000_000, 40_000]] as const) {
      const s = latticeSpacing(270, w, h, 204);
      const count = (w / s + 2.5) * (h / s + 2.5);
      expect(count, `${w} x ${h}`).toBeLessThanOrEqual(limitOf(204));
      expect(count, `${w} x ${h}`).toBeGreaterThan(0.9 * limitOf(204));
    }
  });

  it("makes a graph of a board 300,000 px wide in one part, with a way between its far corners", () => {
    const nodes = wide(14, 21_000);
    const graph = new CornerGraph(nodes, new Obstacles(nodes, 180), { margin: 10, k: 8, cones: true });
    // Four corners for each box and the lattice. Without the limit, the graph has 1.2 million points.
    expect(graph.points.length).toBeLessThanOrEqual(limitOf(nodes.length) + 4 * nodes.length);
    expect(new Set(partsOf(graph)).size).toBe(1);
    // The cells grow with the spacing, so the nearest links alone join the board, and the join has no work.
    expect(graph.joinLooks).toBe(0);
    const [from, to] = [nodes[0]!, nodes.at(-1)!];
    expect(graph.path({ x: from.box.x - 5, y: from.box.y - 5 }, { x: to.box.x + 105, y: to.box.y + 45 })).toBeDefined();
  });

  it("limits the lattice of the soft graph too", () => {
    const nodes = wide(14, 21_000);
    const graph = new SoftGraph(nodes, new Obstacles(nodes, 180), { margin: 10, k: 8 });
    expect(graph.points.length).toBeLessThanOrEqual(limitOf(nodes.length) + 4 * nodes.length);
    const to = nodes.at(-1)!.box;
    expect(graph.path({ x: -5, y: -5 }, { x: to.x + 105, y: to.y + 45 }, () => 1).length).toBeGreaterThan(1);
  }, 60_000);
});

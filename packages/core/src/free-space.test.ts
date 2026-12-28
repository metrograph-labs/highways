import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { rng } from "./fixtures.ts";
import { freeSpace, holdsBox } from "./free-space.ts";
import { boxesOverlap } from "./bench/links.ts";
import { inflate, segmentHitsBox, type Box, type Point } from "./geom.ts";

/** A closed room with walls of 10 units, and a box inside and a box outside. */
const inner: Box = { x: 40, y: 40, w: 20, h: 20 };
const outer: Box = { x: 200, y: 40, w: 20, h: 20 };
const closed: readonly Box[] = [
  { x: 0, y: 0, w: 100, h: 10 },
  { x: 0, y: 90, w: 100, h: 10 },
  { x: 0, y: 10, w: 10, h: 80 },
  { x: 90, y: 10, w: 10, h: 80 },
];
/** The same room with a door in its left wall, away from the box outside. */
const withDoor: readonly Box[] = [closed[0]!, closed[1]!, closed[3]!, { x: 0, y: 10, w: 10, h: 30 }, { x: 0, y: 60, w: 10, h: 30 }];

/** This function gives the boxes that a leg of the way goes through. A point on a boundary does not count. */
const crossed = (way: readonly Point[], boxes: readonly Box[]): Box[] =>
  boxes.filter((b) => way.some((p, i) => i > 0 && segmentHitsBox(way[i - 1]!, p, inflate(b, -1e-6))));

/** This function tells if the point is on the boundary of the box. */
const onEdge = (p: Point, b: Box): boolean =>
  ((p.x === b.x || p.x === b.x + b.w) && p.y >= b.y && p.y <= b.y + b.h) || ((p.y === b.y || p.y === b.y + b.h) && p.x >= b.x && p.x <= b.x + b.w);

/**
 * This function gives the least cost of a way from `a` to `b`, and the count of the states that a plain search visits. It has its own table and no bound on the rest of the way.
 * The cost is the length and `bend` for each turn, as in `way`.
 */
function plain(boxes: readonly Box[], a: Box, b: Box, rim: number, bend: number): { cost: number; visited: number } {
  const lines = (v: number[]): number[] => [...new Set([...v, Math.min(0, ...v) - rim, Math.max(0, ...v) + rim])].sort((p, q) => p - q);
  const mid = (v: number[]): number[] => v.slice(1).map((x, i) => (x + v[i]!) / 2);
  const [xs, ys] = [mid(lines(boxes.flatMap((r) => [r.x, r.x + r.w]))), mid(lines(boxes.flatMap((r) => [r.y, r.y + r.h])))];
  const inside = (r: Box, x: number, y: number): boolean => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
  const free = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < xs.length && j < ys.length && !boxes.some((r) => inside(r, xs[i]!, ys[j]!));
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  const cost = new Map<string, number>();
  const open = new Map<string, { i: number; j: number; dir: number; c: number }>();
  const reach = (i: number, j: number, dir: number, c: number): void => {
    const key = `${i} ${j} ${dir}`;
    if (!free(i, j) || c >= (cost.get(key) ?? Infinity)) return;
    cost.set(key, c);
    open.set(key, { i, j, dir, c });
  };
  for (const [i, x] of xs.entries())
    for (const [j, y] of ys.entries())
      if (inside(a, x, y)) for (const [dx, dy] of steps) reach(i + dx, j + dy, dx === 0 ? 1 : 0, dx === 0 ? Math.abs(ys[j + dy]! - (dy > 0 ? a.y + a.h : a.y)) : Math.abs(xs[i + dx]! - (dx > 0 ? a.x + a.w : a.x)));
  let [least, visited] = [Infinity, 0];
  while (open.size > 0) {
    let [key, top] = [...open][0]!;
    for (const [k, s] of open) if (s.c < top.c) [key, top] = [k, s];
    open.delete(key);
    if (top.c >= least) break;
    visited++;
    const { i, j, dir, c } = top;
    for (const [dx, dy] of steps) {
      const [to, turn] = [dx === 0 ? 1 : 0, (dx === 0 ? 1 : 0) === dir ? 0 : bend];
      const [x, y] = [xs[i + dx], ys[j + dy]];
      if (x === undefined || y === undefined) continue;
      if (inside(b, x, y)) least = Math.min(least, c + turn + (dx === 0 ? Math.abs((dy > 0 ? b.y : b.y + b.h) - ys[j]!) : Math.abs((dx > 0 ? b.x : b.x + b.w) - xs[i]!)));
      else reach(i + dx, j + dy, to, c + turn + Math.abs(x - xs[i]!) + Math.abs(y - ys[j]!));
    }
  }
  return { cost: least, visited };
}

/** This function gives the cost of a way: its length, and `bend` for each turn. */
const costOf = (way: readonly Point[], bend: number): number => {
  const legs = way.slice(1).map((p, i) => ({ long: Math.abs(p.x - way[i]!.x) + Math.abs(p.y - way[i]!.y), flat: p.y === way[i]!.y })).filter((l) => l.long > 0);
  return legs.reduce((sum, l, i) => sum + l.long + (i > 0 && l.flat !== legs[i - 1]!.flat ? bend : 0), 0);
};

describe("holdsBox", () => {
  it("is true for a frame and for the same box, and false for an overlap", () => {
    expect(holdsBox({ x: 0, y: 0, w: 100, h: 100 }, inner)).toBe(true);
    expect(holdsBox(inner, inner)).toBe(true);
    expect(holdsBox(inner, { x: 50, y: 50, w: 20, h: 20 })).toBe(false);
  });
});

describe("the way of freeSpace", () => {
  it("gives no way out of a closed room", () => {
    expect(freeSpace([...closed, inner, outer]).way(inner, outer)).toBeUndefined();
  });

  it("goes through the door, and around the room", () => {
    const boxes = [...withDoor, inner, outer];
    const way = freeSpace(boxes, 20).way(inner, outer)!;
    expect(crossed(way, boxes)).toEqual([]);
    expect(onEdge(way[0]!, inner)).toBe(true);
    expect(onEdge(way.at(-1)!, outer)).toBe(true);
    // The door is on the left, so the way passes the left side of the room.
    expect(Math.min(...way.map((p) => p.x))).toBeLessThan(0);
  });

  it("takes fewer bends when a bend has a cost", () => {
    const boxes = [...withDoor, { x: 120, y: -40, w: 20, h: 60 }, { x: 150, y: 20, w: 20, h: 60 }, inner, outer];
    const bends = (way: readonly Point[]): number => way.filter((p, i) => i > 0 && i < way.length - 1 && (way[i - 1]!.x === p.x) !== (p.x === way[i + 1]!.x)).length;
    const space = freeSpace(boxes, 20);
    expect(bends(space.way(inner, outer, 1000)!)).toBeLessThanOrEqual(bends(space.way(inner, outer)!));
  });

  it("ends on cells of almost no width", () => {
    // The rounding of a sum gave a step between two such cells a cost below zero. The links of the way then made a ring, and the points filled the heap.
    // The numbers are exact: with 6 decimals or fewer, the ring does not come. A test cannot stop a loop in its own process, so a process with a small heap makes the search.
    const boxes: Box[] = [
      { x: 675.7620000000001, y: 503.908, w: 37.444, h: 35.757 },
      { x: 299.762, y: 72.363, w: 36.977000000000004, h: 36.132999999999996 },
      { x: 149.502, y: 36.212, w: 37.583, h: 36.153999999999996 },
      { x: 1159.8099999999997, y: 503.9079999999999, w: 37.701, h: 35.757 },
      { x: 748.3929999999999, y: 36.197, w: 37.146, h: 36.168 },
      { x: 860.918, y: 468.125, w: 36.976, h: 35.786 },
      { x: 1197.5109999999997, y: 503.90800000000013, w: 37.461, h: 35.756 },
      { x: 149.487, y: 539.6650000000001, w: 37.89, h: 35.706 },
      { x: 1009.901, y: 539.6569999999999, w: 37.248000000000005, h: 35.723 },
      { x: 1158.14, y: 930.645, w: 37.659, h: 35.346000000000004 },
    ];
    const code = `import { freeSpace } from ${JSON.stringify(new URL("free-space.ts", import.meta.url).href)};
      const boxes = ${JSON.stringify(boxes)};
      console.log(JSON.stringify(freeSpace(boxes, 10).way(boxes[2], boxes[9], 5)));`;
    const text = execFileSync(process.execPath, ["--max-old-space-size=64", "--input-type=module", "-e", code], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const way = JSON.parse(text) as Point[];
    expect(crossed(way, boxes)).toEqual([]);
    expect(onEdge(way[0]!, boxes[2]!)).toBe(true);
    expect(onEdge(way.at(-1)!, boxes[9]!)).toBe(true);
  });

  it("agrees with the regions on 200 made-up boards, and goes through no box", () => {
    let ways = 0;
    let none = 0;
    for (let seed = 0; seed < 200; seed++) {
      const next = rng(seed);
      const int = (n: number): number => Math.floor(next() * n);
      const boxes: Box[] = [];
      for (let i = 0; i < 70; i++) {
        const long = 10 + int(60);
        boxes.push(int(2) === 0 ? { x: int(160), y: int(160), w: long, h: 5 } : { x: int(160), y: int(160), w: 5, h: long });
      }
      const [a, b] = [boxes[0]!, boxes[1]!];
      if (boxesOverlap(a, b)) continue;
      const space = freeSpace(boxes, 10);
      const near = space.around(a);
      const joined = [...space.around(b)].some((l) => near.has(l));
      const way = space.way(a, b, 5);
      expect(way !== undefined, `seed ${seed}`).toBe(joined);
      if (way === undefined) {
        none++;
        continue;
      }
      ways++;
      expect(crossed(way, boxes), `seed ${seed}`).toEqual([]);
      expect(onEdge(way[0]!, a) && onEdge(way.at(-1)!, b), `seed ${seed}`).toBe(true);
    }
    // Each answer occurs, so the property is not empty.
    expect(ways).toBeGreaterThan(20);
    expect(none).toBeGreaterThan(5);
  });

  it("costs the same as a plain search, and visits fewer states", () => {
    const bends = [0, 5, 60];
    let ways = 0;
    let [mine, all] = [0, 0];
    for (let seed = 0; seed < 90; seed++) {
      const next = rng(1000 + seed);
      const int = (n: number): number => Math.floor(next() * n);
      const boxes = Array.from({ length: 24 }, (): Box => (int(2) === 0 ? { x: int(160), y: int(160), w: 10 + int(50), h: 5 } : { x: int(160), y: int(160), w: 5, h: 10 + int(50) }));
      const [a, b] = [boxes[0]!, boxes[1]!];
      if (boxesOverlap(a, b)) continue;
      const bend = bends[seed % bends.length]!;
      const space = freeSpace(boxes, 10);
      const way = space.way(a, b, bend);
      const want = plain(boxes, a, b, 10, bend);
      expect(way === undefined ? Infinity : costOf(way, bend), `seed ${seed}`).toBeCloseTo(want.cost, 6);
      if (way === undefined) continue;
      ways++;
      mine += space.visited;
      all += want.visited;
    }
    expect(ways).toBeGreaterThan(40);
    expect(mine / all).toBeLessThan(0.2);
  });

  it("gives the same way for a board in other units", () => {
    const boxes = [...withDoor, inner, outer];
    const scale = 2 ** 30;
    const large = boxes.map((b) => ({ x: b.x * scale, y: b.y * scale, w: b.w * scale, h: b.h * scale }));
    const way = freeSpace(boxes, 20).way(inner, outer, 5)!;
    expect(freeSpace(large, 20 * scale).way(large.at(-2)!, large.at(-1)!, 5 * scale)).toEqual(way.map((p) => ({ x: p.x * scale, y: p.y * scale })));
  });
});

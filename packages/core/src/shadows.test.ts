import { describe, expect, it } from "vitest";
import { highwaysRegistry } from "./families/index.ts";
import { dist, inBox, inflate, segmentHitsBox, type Box, type Point } from "./geom.ts";
import { Shadows, sightSlack } from "./shadows.ts";
import { Obstacles } from "./visibility.ts";
import { WayFinder } from "./ways.ts";

const nodesOf = (boxes: readonly Box[]) => boxes.map((box, i) => ({ id: `n${i}`, box }));

/** This function gives a small generator of whole numbers, so a failed board comes back with its seed. */
function draws(seed: number): (n: number) => number {
  let state = seed >>> 0;
  return (n) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * n);
  };
}

/** The two kinds of error of the shadows of one eye, against the sight test of each box. A correct shadow gives no error. */
interface Errors {
  /** The points in a shadow that the sight test sees. One such point loses a link. */
  readonly lost: string[];
  /** The points out of each shadow whose segment goes into a box made smaller by 4 slacks. One such point costs a test. */
  readonly missed: string[];
  readonly hidden: number;
}

function errors(boxes: readonly Box[], pad: number, eye: Point, points: readonly Point[], extent: number): Errors {
  const obstacles = new Obstacles(nodesOf(boxes), 180);
  const slack = sightSlack(extent);
  const shadows = new Shadows(eye, pad, extent);
  for (const b of boxes) shadows.add(b);
  const lost: string[] = [];
  const missed: string[] = [];
  let hidden = 0;
  for (const q of [...points].sort((a, b) => dist(eye, a) - dist(eye, b))) {
    const hides = shadows.hides(q, dist(eye, q));
    if (hides) hidden++;
    if (hides && obstacles.clear(eye, q, pad)) lost.push(JSON.stringify(q));
    if (!hides && boxes.some((b) => b.w > 1 && segmentHitsBox(eye, q, inflate(b, pad - 4 * slack)))) missed.push(JSON.stringify(q));
    if (shadows.closed) expect(hides).toBe(true);
  }
  return { lost, missed, hidden };
}

const free = (boxes: readonly Box[], pad: number, points: readonly Point[]): Point[] => points.filter((p) => !boxes.some((b) => inBox(p, inflate(b, pad))));

describe("Shadows (JOIN-SHADOW)", () => {
  it("hides the points behind a box, and no point in front of it or at its side", () => {
    const shadows = new Shadows({ x: 0, y: 0 }, 0, 100);
    shadows.add({ x: 10, y: -5, w: 10, h: 10 });
    expect(shadows.hides({ x: 5, y: 0 }, 5)).toBe(false);
    expect(shadows.hides({ x: 21, y: 0 }, 21)).toBe(true);
    expect(shadows.hides({ x: 20, y: 15 }, 25)).toBe(false);
    expect(shadows.hides({ x: 40, y: 0 }, 40)).toBe(true);
    expect(shadows.hides({ x: -40, y: 0 }, 40)).toBe(false);
  });

  it("closes the circle when the boxes around the eye leave no gap", () => {
    const ring: readonly Box[] = [
      { x: -20, y: -20, w: 40, h: 10 },
      { x: -20, y: 10, w: 40, h: 10 },
      { x: -20, y: -20, w: 10, h: 40 },
      { x: 10, y: -20, w: 10, h: 40 },
    ];
    const shadows = new Shadows({ x: 0, y: 0 }, 0, 100);
    for (const b of ring) shadows.add(b);
    expect(shadows.closed).toBe(false);
    expect(shadows.hides({ x: 50, y: 7 }, Math.hypot(50, 7))).toBe(true);
    expect(shadows.closed).toBe(true);
  });

  it("gives no shadow to a thin box that the sight test forgives, or to a box with the eye inside it", () => {
    const shadows = new Shadows({ x: 0, y: 0 }, 0, 100);
    shadows.add({ x: 10, y: -50, w: 1e-7, h: 100 });
    shadows.add({ x: -5, y: -5, w: 10, h: 10 });
    expect(shadows.hides({ x: 20, y: 0 }, 20)).toBe(false);
  });

  it("keeps a seam between two boxes open, as the sight test does", () => {
    const boxes: Box[] = [{ x: 10, y: -20, w: 10, h: 20 }, { x: 10, y: 0, w: 10, h: 20 }];
    expect(new Obstacles(nodesOf(boxes), 180).clear({ x: 0, y: 0 }, { x: 30, y: 0 }, 0)).toBe(true);
    expect(errors(boxes, 0, { x: 0, y: 0 }, [{ x: 30, y: 0 }, { x: 30, y: 1 }], 100)).toEqual({ lost: [], missed: [], hidden: 1 });
  });

  it("agrees with the sight test of each box, on boxes that touch, overlap and share corners (property, 90 boards)", () => {
    let hidden = 0;
    for (let seed = 1; seed <= 90; seed++) {
      const next = draws(seed);
      // Each third board is far from the origin, where the rounding of the coordinates is larger than the length that the sight test forgives.
      const at = seed % 3 === 0 ? 1e10 : 0;
      const boxes: Box[] = Array.from({ length: 4 + next(16) }, () => ({ x: at + next(12) * 5, y: next(12) * 5, w: (1 + next(4)) * 5, h: (1 + next(4)) * 5 }));
      const pad = [0, 1.25, 2.5, 2.5][seed % 4]!;
      const grid: Point[] = [];
      for (let x = -5; x <= 85; x += 5) for (let y = -5; y <= 85; y += 5) grid.push({ x: at + x + (seed % 2) * 2.5, y });
      const points = free(boxes, pad, grid);
      for (let i = 0; i < points.length; i += 7) {
        const e = errors(boxes, pad, points[i]!, points, at + 100);
        expect([e.lost, e.missed], `${seed} ${i}`).toEqual([[], []]);
        hidden += e.hidden;
      }
    }
    expect(hidden).toBeGreaterThan(100_000);
  });

  it("agrees with the sight test on the corners of a maze", () => {
    const reg = highwaysRegistry();
    for (const seed of [59, 181679]) {
      const { graph } = reg.generate("maze", seed);
      const ways = new WayFinder(graph.nodes);
      const boxes = graph.nodes.map((n) => n.box);
      const extent = Math.max(...ways.corners.points.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))));
      for (let i = 0; i < ways.corners.points.length; i += 5) {
        const e = errors(boxes, ways.margin / 2, ways.corners.points[i]!, ways.corners.points, extent);
        expect([e.lost, e.missed], `${seed} ${i}`).toEqual([[], []]);
      }
    }
  });
});

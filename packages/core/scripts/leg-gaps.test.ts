import { describe, expect, it } from "vitest";
import type { Point } from "../src/geom.ts";
import type { Graph } from "../src/model.ts";
import { legGaps } from "./leg-gaps.ts";

const free: Graph = { nodes: [], edges: [] };
/** Two routes with a level middle leg each, `gap` units apart. */
const pair = (gap: number): { routes: { edge: string; points: Point[] }[] } => ({
  routes: [
    { edge: "a", points: [{ x: 0, y: -50 }, { x: 20, y: 0 }, { x: 120, y: 0 }, { x: 140, y: -50 }] },
    { edge: "b", points: [{ x: 0, y: 50 }, { x: 20, y: gap }, { x: 120, y: gap }, { x: 140, y: 50 }] },
  ],
});

describe("legGaps", () => {
  it("counts a pair of parallel legs below 4 units, and not a wide or a shared one", () => {
    expect(legGaps(free, pair(3))).toEqual({ narrow: 1, room: 1 });
    expect(legGaps(free, pair(4))).toEqual({ narrow: 0, room: 0 });
    expect(legGaps(free, pair(0))).toEqual({ narrow: 0, room: 0 });
  });

  it("finds no room between two boxes", () => {
    const wall = (y: number): Graph["nodes"][number] => ({ id: `w${y}`, box: { x: 30, y, w: 80, h: 10 } });
    expect(legGaps({ nodes: [wall(-12), wall(5)], edges: [] }, pair(3))).toEqual({ narrow: 1, room: 0 });
    expect(legGaps({ nodes: [wall(-12)], edges: [] }, pair(3))).toEqual({ narrow: 1, room: 1 });
  });
});

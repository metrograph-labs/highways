import { describe, expect, it } from "vitest";
import type { Point } from "../src/geom.ts";
import type { Graph } from "../src/model.ts";
import { spareBends } from "./spare-bends.ts";

const free: Graph = { nodes: [], edges: [] };
const jog: readonly Point[] = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 60, y: 10 }, { x: 100, y: 0 }, { x: 120, y: 0 }];

describe("spareBends", () => {
  it("counts a bend that has a free straight line, and not the bends next to an end", () => {
    expect(spareBends(free, { routes: [{ edge: "a", points: jog }] })).toEqual({ bends: 3, inner: 1, spare: 1 });
    expect(spareBends(free, { routes: [{ edge: "a", points: jog }, { edge: "b", points: jog }] })).toEqual({ bends: 6, inner: 2, spare: 2 });
  });

  it("keeps a bend around a box, a bend that saves a crossing, and a bend where two ways part", () => {
    const wall: Graph = { nodes: [{ id: "w", box: { x: 55, y: -10, w: 10, h: 15 } }], edges: [] };
    expect(spareBends(wall, { routes: [{ edge: "a", points: jog }] }).spare).toBe(0);
    const peak = [{ x: 60, y: -60 }, { x: 60, y: 5 }];
    expect(spareBends(free, { routes: [{ edge: "a", points: jog }, { edge: "b", points: peak }] }).spare).toBe(0);
    const other = [...jog.slice(0, 3), { x: 100, y: 50 }, { x: 120, y: 50 }];
    expect(spareBends(free, { routes: [{ edge: "a", points: jog }, { edge: "b", points: other }] }).spare).toBe(0);
  });
});

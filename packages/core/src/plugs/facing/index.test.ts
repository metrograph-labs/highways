import { describe, expect, it } from "vitest";
import type { Graph } from "../../model.ts";
import { facingEnds } from "./index.ts";

/** Two boxes side by side. The port `fixed` of the box a has a place, and the port `south` has only a side. */
const graph: Graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 40, h: 40 }, ports: [{ id: "fixed", side: "north", along: 0.25 }, { id: "south", side: "south" }] },
    { id: "b", box: { x: 200, y: 0, w: 40, h: 40 } },
  ],
  edges: [
    { id: "free", source: { node: "a" }, target: { node: "b" } },
    { id: "fixed", source: { node: "a", port: "fixed" }, target: { node: "b" } },
    { id: "lost", source: { node: "a" }, target: { node: "none" } },
    { id: "south", source: { node: "a", port: "south" }, target: { node: "b" } },
  ],
};

describe("the plug strategy facing", () => {
  const pairs = facingEnds({ graph });

  it("gives one entry for each edge with two known nodes, in the order of the edges", () => {
    expect(pairs.map((p) => p.edge)).toEqual(["free", "fixed", "south"]);
  });

  it("puts a free plug on the side that faces the other end", () => {
    expect(pairs[0]!.source).toMatchObject({ point: { x: 40, y: 20 }, normal: { x: 1, y: 0 } });
    expect(pairs[0]!.target).toMatchObject({ point: { x: 200, y: 20 }, normal: { x: -1, y: 0 } });
  });

  it("keeps the point of a fixed port, and the side of a port with a side", () => {
    expect(pairs[1]!.source.point).toEqual({ x: 10, y: 0 });
    expect(pairs[2]!.source.point.y).toBe(40);
    expect(pairs[2]!.source.normal).toMatchObject({ x: 0, y: 1 });
  });
});

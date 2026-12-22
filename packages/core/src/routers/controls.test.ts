import { describe, expect, it } from "vitest";
import type { Graph } from "../model.ts";
import { plugsRouter } from "./plugs.ts";
import { boxExit, straightRouter } from "./straight.ts";

/** The box w is between a and b, so a line from a to b goes through it. */
const graph: Graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 40, h: 40 } },
    { id: "w", box: { x: 100, y: 0, w: 40, h: 40 } },
    { id: "b", box: { x: 200, y: 0, w: 40, h: 40 } },
  ],
  edges: [
    { id: "ab", source: { node: "a" }, target: { node: "b" } },
    { id: "aw", source: { node: "a" }, target: { node: "w" } },
    { id: "lost", source: { node: "a" }, target: { node: "none" } },
  ],
};

describe("the control routers straight and plugs", () => {
  it("finds the point where a ray leaves a box", () => {
    expect(boxExit({ x: 0, y: 0, w: 40, h: 20 }, { x: 100, y: 10 })).toEqual({ x: 40, y: 10 });
    expect(boxExit({ x: 0, y: 0, w: 40, h: 20 }, { x: 20, y: 10 })).toEqual({ x: 20, y: 10 });
  });

  it("straight gives one line between the two boxes for each edge with two known nodes", () => {
    const { routes } = straightRouter.route(graph);
    expect(routes.map((r) => r.edge)).toEqual(["ab", "aw"]);
    expect(routes[0]!.points).toEqual([{ x: 40, y: 20 }, { x: 200, y: 20 }]);
  });

  it("plugs starts and ends at the plugs that face the other box", () => {
    const { routes } = plugsRouter.route(graph);
    expect(routes[0]!.points[0]).toEqual({ x: 40, y: 20 });
    expect(routes[0]!.points.at(-1)).toEqual({ x: 200, y: 20 });
  });

  it("marks a line that goes through a box, and no other line", () => {
    for (const router of [straightRouter, plugsRouter]) {
      const { routes } = router.route(graph);
      expect(routes[0]!.through, router.name).toBeDefined();
      expect(routes[1]!.through, router.name).toBeUndefined();
    }
  });
});

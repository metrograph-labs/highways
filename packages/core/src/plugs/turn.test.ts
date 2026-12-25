import { describe, expect, it } from "vitest";
import { HIGHWAYS_FAMILIES, highwaysRegistry } from "../families/index.ts";
import { polylineLength, segmentHitsBox } from "../geom.ts";
import type { Graph } from "../model.ts";
import { cornersRouter } from "../routers/corners.ts";
import { hookEnds } from "./turn.ts";

const plain = cornersRouter({ name: "plain" });
const turned = cornersRouter({ name: "turned", turnHooks: true });

/** Two boxes with 5 between their facing walls, and with a step between their centers. */
const close: Graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 40, w: 50, h: 20 } },
    { id: "b", box: { x: 55, y: 0, w: 50, h: 20 } },
  ],
  edges: [{ id: "ab", source: { node: "a" }, target: { node: "b" } }],
};

describe("turnHooks", () => {
  it("counts the ends that come back", () => {
    expect(hookEnds([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 9 }])).toBe(0);
    expect(hookEnds([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 9 }, { x: -9, y: 9 }])).toBe(1);
    expect(hookEnds([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0, y: 9 }, { x: 5, y: 9 }])).toBe(2);
    expect(hookEnds([{ x: 0, y: 0 }, { x: 5, y: 0 }])).toBe(0);
  });

  it("turns the plugs of two boxes that stand closer than two margins", () => {
    const before = plain.route(close).routes[0]!;
    const after = turned.route(close).routes[0]!;
    expect(hookEnds(before.points)).toBe(2);
    expect(hookEnds(after.points)).toBe(0);
    expect(after.through).toBeUndefined();
    for (let i = 1; i < after.points.length; i++) for (const n of close.nodes) expect(segmentHitsBox(after.points[i - 1]!, after.points[i]!, n.box)).toBe(false);
  });

  it("puts a turned plug of a long bar in front of the other box, so the route does not go back along the bar", () => {
    const bar: Graph = {
      nodes: [
        { id: "bar", box: { x: 0, y: 184, w: 776, h: 20 } },
        { id: "chip", box: { x: 14, y: 0, w: 72, h: 44 } },
        { id: "stop", box: { x: 15, y: 84, w: 72, h: 44 } },
      ],
      edges: [{ id: "bar-chip", source: { node: "bar" }, target: { node: "chip" } }],
    };
    const before = plain.route(bar).routes[0]!;
    const after = turned.route(bar).routes[0]!;
    expect(hookEnds(before.points)).toBeGreaterThan(0);
    expect(hookEnds(after.points)).toBe(0);
    // A plug near the middle of the bar is over 300 from the chip, so its route is longer than the route with the hook.
    expect(polylineLength(after.points)).toBeLessThan(polylineLength(before.points));
  });

  it("keeps the plug that the graph fixes", () => {
    const [a, b] = close.nodes as [Graph["nodes"][number], Graph["nodes"][number]];
    const fixed: Graph = {
      nodes: [{ ...a, ports: [{ id: "p", side: "east" }] }, { ...b, ports: [{ id: "q", side: "west" }] }],
      edges: [{ id: "ab", source: { node: "a", port: "p" }, target: { node: "b", port: "q" } }],
    };
    expect(turned.route(fixed)).toEqual(plain.route(fixed));
  });

  it("does nothing with a gap between the plugs, because the gap owns their places", () => {
    expect(cornersRouter({ name: "g", plugGap: 6, turnHooks: true }).route(close)).toEqual(cornersRouter({ name: "g", plugGap: 6 }).route(close));
  });

  it("changes only the routes with a hook, and never adds a hook or a way through a box", () => {
    const registry = highwaysRegistry();
    let changed = 0;
    for (const family of HIGHWAYS_FAMILIES) {
      const graph = registry.generate(family.name, 0).graph;
      const before = plain.route(graph).routes;
      turned.route(graph).routes.forEach((route, i) => {
        const old = before[i]!;
        if (route.frame !== undefined || hookEnds(old.points) === 0) return expect(route).toEqual(old);
        if (JSON.stringify(route) === JSON.stringify(old)) return;
        changed++;
        expect(hookEnds(route.points), `${family.name} ${route.edge}`).toBeLessThan(hookEnds(old.points));
        expect(route.through ?? []).toEqual([]);
        expect(polylineLength(route.points)).toBeGreaterThan(0);
      });
    }
    expect(changed).toBeGreaterThan(0);
  }, 60_000);

  it("gives the same routes in a session", () => {
    const session = turned.session!(close);
    expect(session.route(close.edges)).toEqual(turned.route(close));
    session.dispose();
  });
});

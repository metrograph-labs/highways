import { describe, expect, it } from "vitest";
import { makeFixture, FIXTURES } from "../../fixtures.ts";
import { highwayRouterStrategy } from "../../highways/router.ts";
import type { Graph, Node } from "../../model.ts";
import { openBoard } from "../../room/index.ts";
import { groupStrategies, highwayStrategies, plugStrategies, roomStrategies, routerStrategies } from "../../strategies/index.ts";
import { asRouter, type Strategy } from "../../strategies/index.ts";
import { runPipeline, strategyKey } from "./index.ts";

const graph = makeFixture(FIXTURES.find((f) => f.name === "small-clustered")!);
const corners = routerStrategies.corners as unknown as Strategy<"router">;
const sections = routerStrategies.sections as unknown as Strategy<"router">;

describe("the whole strategy pipeline", () => {
  it("gives the routes of its router on the same board", () => {
    const out = runPipeline(graph, { router: corners });
    expect(out.graph.nodes).toEqual(graph.nodes);
    expect(out.result).toEqual(asRouter(corners).route(graph));
  });

  it("finds the option of a router that takes a rule of a step", () => {
    expect(strategyKey(corners, "plugs")).toBe("plug");
    expect(strategyKey(corners, "group")).toBeUndefined();
    expect(strategyKey(sections, "group")).toBeDefined();
  });

  it("gives a rule only to a router that reads it", () => {
    const plugs = plugStrategies.spread as unknown as Strategy<"plugs">;
    expect(runPipeline(graph, { router: corners, plugs }).result).toEqual(asRouter(corners, { plug: plugs }).route(graph));
    const group = groupStrategies.kd as unknown as Strategy<"group">;
    expect(runPipeline(graph, { router: corners, group }).result).toEqual(asRouter(corners).route(graph));
  });

  it("lets a highway strategy take the place of the router", () => {
    const highway = highwayStrategies["shared-ways"] as unknown as Strategy<"highway">;
    const out = runPipeline(graph, { router: corners, highway });
    expect(out.result).toEqual(asRouter(highwayRouterStrategy(highway) as unknown as Strategy<"router">).route(graph));
  });

  it("opens the gaps of the board before the routes, with a room strategy", () => {
    const out = runPipeline(graph, { router: corners, room: roomStrategies.routes as unknown as Strategy<"room"> });
    expect(out.graph.nodes.map((n) => n.id)).toEqual(graph.nodes.map((n) => n.id));
    expect(out.graph.nodes.map((n) => [n.box.w, n.box.h])).toEqual(graph.nodes.map((n) => [n.box.w, n.box.h]));
    expect(out.result).toEqual(asRouter(corners).route(out.graph));
  });

  describe("on a board with frames", () => {
    const box = (id: string, x: number, y: number, w: number, h: number, parent?: string): Node => ({ id, box: { x, y, w, h }, ...(parent === undefined ? {} : { parent }) });
    // Two cards with three rows each, 6 units apart. A tall box on the right starts between the rows, so its top edge makes a gap inside the cards.
    const rows = (card: string, x: number): Node[] => [0, 1, 2].map((i) => box(`${card}${i}`, x + 4, 24 + i * 24, 72, 20, card));
    const board: Graph = {
      nodes: [box("a", 0, 0, 80, 100), ...rows("a", 0), box("b", 86, 0, 80, 100), ...rows("b", 86), box("c", 172, 50, 80, 20), box("d", 172, 76, 80, 20)],
      edges: [["a0", "b1"], ["a1", "b2"], ["a2", "b0"], ["a0", "c"], ["a1", "d"], ["b0", "d"], ["b2", "c"], ["a2", "c"], ["a2", "d"]].map(([s, t], i) => ({ id: `e${i}`, source: { node: s! }, target: { node: t! } })),
    };
    const place = (nodes: readonly Node[], id: string) => nodes.find((n) => n.id === id)!.box;

    it.each(Object.entries(roomStrategies))("moves the rows of a card with the card: %s", (name, room) => {
      const out = runPipeline(board, { router: corners, room: room as unknown as Strategy<"room"> });
      // The rule of `levels` opens no gap on a board of four outer boxes.
      if (name !== "levels") expect(place(out.graph.nodes, "b").x).toBeGreaterThan(86);
      for (const n of board.nodes) {
        if (n.parent === undefined) continue;
        const [before, after] = [board.nodes, out.graph.nodes].map((nodes) => ({ x: place(nodes, n.id).x - place(nodes, n.parent!).x, y: place(nodes, n.id).y - place(nodes, n.parent!).y }));
        expect(after, n.id).toEqual(before);
      }
      expect(out.result.routes.length).toBe(board.edges.length);
    });

    it("gives the room only the outer boxes, with the links of the rows on their cards", () => {
      const seen: unknown[] = [];
      openBoard(board, (input) => (seen.push(input.items.map((n) => n.id), [...input.links].sort((u, v) => (u.source + u.target < v.source + v.target ? -1 : 1))), []));
      expect(seen).toEqual([["a", "b", "c", "d"], [{ source: "a", target: "b", count: 3 }, { source: "a", target: "c", count: 2 }, { source: "a", target: "d", count: 2 }, { source: "b", target: "c", count: 1 }, { source: "b", target: "d", count: 1 }]]);
    });

    it("refuses a parent that names no node", () => {
      expect(() => openBoard({ nodes: [box("a", 0, 0, 9, 9, "none")], edges: [] }, () => [])).toThrow(RangeError);
    });
  });
});

import { grow, structureMeasures } from "@mark1russell7/layout-contract";
import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { graphInput, inputGraph } from "../../bench/screen/forms.ts";
import { randomBoard, randomOptions } from "../../bench/random-boards.test-util.ts";
import { ringBreaks } from "../../box-margins.ts";
import type { Graph, Node, Result } from "../../model.ts";
import { checkOptions } from "../../strategies/options.ts";
import { elbowRoutes } from "../elbow/routes.ts";
import { AROUND_DEFAULTS, AROUND_SCHEMA, aroundRouter, aroundStrategy, type AroundOptions } from "./index.ts";
import { aroundRoutes } from "./routes.ts";

const node = (id: string, x: number, y: number, more: Partial<Node> = {}): Node => ({ id, box: { x, y, w: 40, h: 40 }, ...more });
const edge = (id: string, source: string, target: string) => ({ id, source: { node: source }, target: { node: target } });
const pointsOf = (result: Result) => result.routes.map((r) => r.points);
const lengthOf = (result: Result): number => result.routes.reduce((sum, r) => sum + r.points.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - r.points[i]!.x, q.y - r.points[i]!.y), 0), 0);

/** Two boxes with a wall between them. */
const WALLED: Graph = { nodes: [node("a", 0, 0), node("b", 0, 200), node("wall", 0, 100)], edges: [edge("e", "a", "b")] };

/** This function gives the measure `structure.orbit.lines` of the routes. */
function intrusion(graph: Graph, result: Result): number {
  const ends = new Map(graph.edges.map((e) => [e.id, e]));
  return structureMeasures({
    boxes: graph.nodes.map((n) => ({ id: n.id, ...n.box, ...(n.orbit === undefined ? {} : { orbit: n.orbit }) })),
    edges: result.routes.map((r) => ({ id: r.edge, source: ends.get(r.edge)!.source.node, target: ends.get(r.edge)!.target.node, points: r.points })),
  })["structure.orbit.lines"]!;
}

/** The sample of the orbits: 24 boxes on a loose grid with a seeded shift, an edge between random boxes for each, and an orbit on each third box. */
const SAMPLE: Graph = (() => {
  const random = mulberry32(seedOf("around/orbit-sample"));
  const nodes = Array.from({ length: 24 }, (_, i) => node(`n${i}`, (i % 6) * 120 + 40 * random(), Math.floor(i / 6) * 120 + 40 * random(), i % 3 === 0 ? { orbit: 30 } : {}));
  return { nodes, edges: nodes.map((n, i) => edge(`e${i}`, n.id, `n${(i + 1 + Math.floor(random() * 22)) % 24}`)) };
})();

describe("the router around", () => {
  it("goes around a box in the way, where the elbow goes through it", () => {
    expect(aroundRouter().route(WALLED).routes[0]!.through).toBeUndefined();
    expect(elbowRoutes(WALLED).routes[0]!.points).toHaveLength(2);
    const free = { ...WALLED, nodes: WALLED.nodes.slice(0, 2) };
    expect(pointsOf(aroundRouter().route(free))).toEqual(pointsOf(elbowRoutes(free)));
  });

  it("keeps the margin from each box that is not an end", () => {
    const { x, y, w, h } = grow(WALLED.nodes[2]!.box, 14);
    const points = aroundRouter({ margin: 14 }).route(WALLED).routes[0]!.points;
    expect(points.length).toBeGreaterThan(2);
    points.slice(1).forEach((q, i) => {
      const p = points[i]!;
      const apart = Math.max(p.x, q.x) <= x || Math.min(p.x, q.x) >= x + w || Math.max(p.y, q.y) <= y || Math.min(p.y, q.y) >= y + h;
      expect(apart).toBe(true);
    });
  });

  it("goes through no box on each random board that gives it room", () => {
    fc.assert(
      fc.property(randomBoard, (board) => {
        for (const route of aroundRouter({ margin: 3, nearest: Infinity }).route(board).routes) expect(route.through).toBeUndefined();
      }),
      { seed: seedOf("around/clear"), numRuns: 100 },
    );
  });

  it("gives the elbow when the ends are closed in", () => {
    const boxed: Graph = { nodes: [node("a", 0, 0), node("b", 0, 300), node("n", 0, -45), node("s", 0, 45), node("w", -45, 0), node("e", 45, 0)], edges: [edge("e", "a", "b")] };
    expect(pointsOf(aroundRouter().route(boxed))).toEqual(pointsOf(elbowRoutes(boxed)));
  });

  it("reads only the nearest boxes", () => {
    // The box "low" is the nearest to the middle between the ends, so a search of one box does not see the wide box.
    const wide: Node = { id: "wide", box: { x: -100, y: 140, w: 240, h: 30 } };
    const board: Graph = { nodes: [node("a", 0, 0), node("b", 0, 200), node("low", 30, 100), wide], edges: WALLED.edges };
    expect(aroundRouter({ nearest: 1 }).route(board).routes[0]!.through).toEqual(["wide"]);
    expect(aroundRouter({ nearest: 2 }).route(board).routes[0]!.through).toBeUndefined();
  });

  it("does not close the way with the frame of an end", () => {
    const framed: Graph = { nodes: [{ id: "f", box: { x: -20, y: -20, w: 80, h: 80 } }, node("a", 0, 0, { parent: "f" }), node("b", 0, 200)], edges: [edge("e", "a", "b")] };
    expect(pointsOf(aroundRouter().route(framed))).toEqual([
      [
        { x: 20, y: 40 },
        { x: 20, y: 200 },
      ],
    ]);
  });

  it("has a strategy with valid defaults, which the router reads", () => {
    expect(checkOptions(aroundStrategy, AROUND_DEFAULTS)).toEqual([]);
    expect(aroundStrategy.run(SAMPLE, AROUND_DEFAULTS)).toEqual(aroundRouter().route(SAMPLE));
  });
});

describe("the orbit of a box in the router around", () => {
  it("lowers structure.orbit.lines on the sample, for a longer way", () => {
    const [off, on] = [aroundRouter({ orbitCost: 0 }).route(SAMPLE), aroundRouter().route(SAMPLE)];
    expect(intrusion(SAMPLE, off)).toBeGreaterThan(0.05);
    expect(intrusion(SAMPLE, on)).toBeLessThan(0.5 * intrusion(SAMPLE, off));
    expect(lengthOf(on)).toBeLessThan(1.15 * lengthOf(off));
  });

  it("comes from the field `orbit` of a layout record", () => {
    const back = inputGraph(graphInput(SAMPLE, { id: "orbits", set: "test", family: "test", seed: 0 }));
    expect(back.nodes.map((n) => n.orbit)).toEqual(SAMPLE.nodes.map((n) => n.orbit));
  });

  it("keeps out of the margin of a node, as its strategy does", () => {
    const board: Graph = { ...WALLED, nodes: [...WALLED.nodes.slice(0, 2), { ...WALLED.nodes[2]!, margin: 30 }] };
    const result = aroundRouter().route(board);
    expect(ringBreaks(board, result.routes)).toBe(0);
    expect(ringBreaks(board, aroundRouter().route(WALLED).routes)).toBeGreaterThan(0);
    expect(result).toEqual(aroundStrategy.run(board));
  });

  it("measures the orbit of a box with a margin from the box", () => {
    const board = (margin: number, orbit: number): Graph => ({ ...WALLED, nodes: [...WALLED.nodes.slice(0, 2), { ...WALLED.nodes[2]!, margin, orbit }] });
    expect(pointsOf(aroundRouter().route(board(20, 30)))).toEqual(pointsOf(aroundRouter().route(board(20, 0))));
    expect(intrusion(board(20, 60), aroundRouter().route(board(20, 60)))).toBeLessThan(intrusion(board(20, 60), aroundRouter().route(board(20, 0))));
  });

  it("refuses an orbit that is not a finite number of 0 or more", () => {
    for (const orbit of [-1, Number.NaN, Infinity, { top: 60 } as unknown as number]) {
      const board: Graph = { ...WALLED, nodes: [...WALLED.nodes.slice(0, 2), { ...WALLED.nodes[2]!, orbit }] };
      expect(() => aroundRouter().route(board)).toThrow(/The orbit of the node "wall"/);
    }
  });

  it("is a cost and not a rule: a way crosses an orbit that closes the room", () => {
    const wide: Graph = { nodes: [...WALLED.nodes.slice(0, 2), node("wall", 0, 100, { orbit: 2000 })], edges: WALLED.edges };
    const route = aroundRouter().route(wide).routes[0]!;
    expect(route.through).toBeUndefined();
    expect(intrusion(wide, { routes: [route] })).toBeGreaterThan(0);
    // The orbits of the two ends are free.
    const ends: Graph = { nodes: WALLED.nodes.map((n) => (n.id === "wall" ? n : { ...n, orbit: 50 })), edges: WALLED.edges };
    expect(aroundRouter().route(ends)).toEqual(aroundRouter().route(WALLED));
  });

  it("changes nothing for a board with no orbit, an orbit of 0 or a cost of 0", () => {
    fc.assert(
      fc.property(randomBoard, randomOptions(AROUND_SCHEMA), fc.integer({ min: 1, max: 40 }), (board, some, orbit) => {
        const options = some as Partial<AroundOptions>;
        const plain = aroundRouter(options).route(board);
        // The function aroundRoutes has no code for orbits, so it holds the result from before them.
        const all = aroundRouter({ ...options, nearest: Infinity }).route(board);
        expect(pointsOf(all)).toEqual(pointsOf(aroundRoutes(board, options)));
        const withOrbit = (o: Node["orbit"]): Graph => ({ ...board, nodes: board.nodes.map((n) => ({ ...n, ...(o === undefined ? {} : { orbit: o }) })) });
        expect(aroundRouter(options).route(withOrbit(0))).toEqual(plain);
        expect(aroundRouter(options).route(withOrbit({ top: 0, right: 0, bottom: 0, left: 0 }))).toEqual(plain);
        expect(aroundRouter({ ...options, orbitCost: 0 }).route(withOrbit(orbit))).toEqual(plain);
      }),
      { seed: seedOf("around/no-orbit"), numRuns: 150 },
    );
  });

  it("never lengthens the stretch in the orbits of an edge", () => {
    fc.assert(
      fc.property(randomBoard, fc.integer({ min: 4, max: 40 }), (board, orbit) => {
        // One orbit for each board, so no stretch counts two times.
        const graph: Graph = { ...board, nodes: board.nodes.map((n, i) => (i === 0 ? { ...n, orbit } : n)) };
        const inside = grow(graph.nodes[0]!.box, orbit);
        const stretch = (points: Result["routes"][number]["points"]): number =>
          points.slice(1).reduce((sum, q, i) => {
            const p = points[i]!;
            const part = (k: "x" | "y", lo: number, size: number): number => Math.max(0, Math.min(Math.max(p[k], q[k]), lo + size) - Math.max(Math.min(p[k], q[k]), lo));
            const on = (k: "x" | "y", lo: number, size: number): boolean => p[k] > lo + 1e-6 && p[k] < lo + size - 1e-6;
            return sum + (p.y === q.y ? (on("y", inside.y, inside.h) ? part("x", inside.x, inside.w) : 0) : on("x", inside.x, inside.w) ? part("y", inside.y, inside.h) : 0);
          }, 0);
        const total = (cost: number): number =>
          aroundRouter({ margin: 3, bendCost: 0, orbitCost: cost })
            .route(graph)
            .routes.filter((_, i) => graph.edges[i]!.source.node !== "n0" && graph.edges[i]!.target.node !== "n0")
            .reduce((sum, r) => sum + stretch(r.points), 0);
        expect(total(4)).toBeLessThanOrEqual(total(0) + 1e-6);
      }),
      { seed: seedOf("around/orbit-stretch"), numRuns: 150 },
    );
  });
});

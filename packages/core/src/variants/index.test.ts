import { describe, expect, it } from "vitest";
import { checkProperties } from "../bench/properties.ts";
import { makeFixture } from "../fixtures.ts";
import type { Graph, Node } from "../model.ts";
import { shuffleEdges } from "../order/index.ts";
import type { Section } from "../sections.ts";
import { groupStrategies, highwayStrategies, levelStrategies, plugStrategies, roomStrategies, routerStrategies, wholeStrategies } from "../strategies/builtins.ts";
import { KEYED_STRATEGIES } from "../strategies/index.ts";
import { STEPS, listStrategies, type AnyStrategy, type Strategy } from "../strategies/model.ts";
import { catalogOperators } from "../strategies/unscreened.ts";
import { WayFinder } from "../ways.ts";
import { edgeOrderVariant, metricNodes, metricVariant, neighborVariant, repairVariant, VARIANT_KINDS, VARIANT_TRANSFORMS, variantsOf, withNeighborEdges } from "./index.ts";

const board: Graph = makeFixture({ name: "variants", kind: "collections", nodes: 30, edgesPerNode: 2, seed: 5, fixedPorts: 0.2 });
const box = (id: string, x: number, y: number): Node => ({ id, box: { x: x - 5, y: y - 5, w: 10, h: 10 } });
const names = (s: unknown): string[] => variantsOf(s as AnyStrategy).map((v) => v.strategy.name);

/** The groups of a tree at the depth 1, as sorted lists of indices. */
const parts = (root: Section): number[][] => root.children.map((c) => [...c.nodes].sort((a, b) => a - b)).sort((a, b) => a[0]! - b[0]!);

describe("variantsOf", () => {
  it("gives the variants of each step", () => {
    expect(names(groupStrategies.quadtree)).toEqual(["quadtree+diamond", "quadtree+rank", "quadtree+gabriel", "quadtree+stable", "quadtree+short", "quadtree+long"]);
    expect(names(routerStrategies.shared)).toEqual(["shared+k4", "shared+k16", "shared+stable", "shared+short", "shared+long", "shared+repair", "shared+links"]);
    expect(names(highwayStrategies.keys)).toEqual(["keys+k4", "keys+k16", "keys+stable", "keys+short", "keys+long", "keys+links"]);
    expect(names(plugStrategies.spread)).toEqual(["spread+stable", "spread+short", "spread+long"]);
    expect(names(levelStrategies.venation)).toEqual(["venation+gabriel", "venation+stable", "venation+short", "venation+long"]);
    expect(names(levelStrategies.depths)).toEqual(["depths+stable", "depths+short", "depths+long"]);
    expect(names(wholeStrategies.pipeline)).toEqual(["pipeline+stable", "pipeline+short", "pipeline+long", "pipeline+repair"]);
    expect(names(roomStrategies.routes)).toEqual([]);
  });

  it("gives no variant that sets the default of its strategy", () => {
    const gabriel = { ...levelStrategies.venation, defaults: { ...levelStrategies.venation.defaults, backbone: "gabriel" } };
    expect(names(gabriel)).not.toContain("venation+gabriel");
  });

  it("gives no variant with a value that the schema of the strategy refuses", () => {
    const portfolio = listStrategies(KEYED_STRATEGIES, "router").find((s) => s.name === "portfolio");
    // The router `portfolio` takes the k 3, 5 and 8 only, and it has no cost of a link.
    expect(names(portfolio)).toEqual(["portfolio+stable", "portfolio+short", "portfolio+long", "portfolio+repair"]);
  });

  it("gives a name that no strategy has, in the step of its operator", () => {
    for (const step of STEPS) {
      const all = listStrategies(KEYED_STRATEGIES, step) as readonly AnyStrategy[];
      const known = new Set(all.map((s) => s.name));
      const made = all.flatMap((s) => variantsOf(s));
      expect(made.every((v) => v.strategy.step === step && known.has(v.operator) && !known.has(v.strategy.name))).toBe(true);
      expect(new Set(made.map((v) => v.strategy.name)).size).toBe(made.length);
    }
  });

  it("has a transform of each kind", () => {
    expect([...new Set(VARIANT_TRANSFORMS.map((t) => t.kind))]).toEqual([...VARIANT_KINDS]);
  });
});

describe("the metric transforms", () => {
  it("turns the plane by 45 degrees and keeps the distances", () => {
    const [a, b] = metricNodes([box("a", 0, 0), box("b", 30, 40)], "diamond");
    const d = Math.hypot(b!.box.x - a!.box.x, b!.box.y - a!.box.y);
    expect(d).toBeCloseTo(50, 9);
    expect(b!.box.w).toBe(10);
  });

  it("gives equal coordinates one rank", () => {
    const at = metricNodes([box("a", 0, 0), box("b", 1000, 0), box("c", 1000, 7)], "rank").map((n) => [n.box.x + 5, n.box.y + 5]);
    expect(at).toEqual([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
  });

  it("gives four groups around a point where the quadtree cuts each group", () => {
    // Each arm of a plus goes along an axis, so the lines of the quadtree cut each arm. The turned lines go between the arms.
    const arm = (dx: number, dy: number, n: string): Node[] => [-1, 0, 1].map((o) => box(`${n}${o}`, dx * 200 + (dy === 0 ? 0 : o * 20), dy * 200 + (dx === 0 ? 0 : o * 20)));
    const nodes = [...arm(1, 0, "e"), ...arm(-1, 0, "w"), ...arm(0, 1, "s"), ...arm(0, -1, "n")];
    const turned = metricVariant(groupStrategies.quadtree as unknown as Strategy<"group">, "diamond") as Strategy<"group">;
    expect(parts(turned.run({ nodes, edges: [] }))).toEqual([
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [9, 10, 11],
    ]);
    expect(parts(groupStrategies.quadtree.run({ nodes, edges: [] }))).not.toEqual(parts(turned.run({ nodes, edges: [] })));
  });

  it("gives cells on the board", () => {
    const root = (metricVariant(groupStrategies.kd as unknown as Strategy<"group">, "rank") as Strategy<"group">).run(board);
    const check = (s: Section): void => {
      for (const i of s.nodes) {
        const b = board.nodes[i]!.box;
        expect(b.x >= s.cell.x - 1e-9 && b.x + b.w <= s.cell.x + s.cell.w + 1e-9).toBe(true);
      }
      s.children.forEach(check);
    };
    check(root);
  });
});

describe("the neighbor transforms", () => {
  it("adds one edge for each near pair with no edge", () => {
    const graph: Graph = { nodes: [box("a", 0, 0), box("b", 50, 0), box("c", 100, 0)], edges: [{ id: "e", source: { node: "b" }, target: { node: "a" } }] };
    const more = withNeighborEdges(graph).edges;
    expect(more.map((e) => [e.source.node, e.target.node])).toEqual([
      ["b", "a"],
      ["b", "c"],
    ]);
    expect(new Set(withNeighborEdges({ ...graph, edges: [{ ...graph.edges[0]!, id: "near:b:c" }] }).edges.map((e) => e.id)).size).toBe(2);
  });

  it("changes the groups of a rule that reads the edges, and no other rule", () => {
    const run = (s: unknown): number[][] => parts((neighborVariant(s as Strategy<"group">) as Strategy<"group">).run(board));
    expect(run(groupStrategies.quadtree)).toEqual(parts(groupStrategies.quadtree.run(board)));
    expect(run(catalogOperators.sorting)).not.toEqual(parts(catalogOperators.sorting.run(board)));
  });
});

describe("the edge order transforms", () => {
  it("gives the same routes for each order of the input", () => {
    for (const order of ["stable", "short", "long"] as const) {
      const s = edgeOrderVariant(routerStrategies.shared as unknown as AnyStrategy, order) as Strategy<"router">;
      const routes = (g: Graph) => [...s.run(g).routes].sort((a, b) => (a.edge < b.edge ? -1 : 1));
      expect(routes(shuffleEdges(board, 3))).toEqual(routes(board));
      expect(s.run(board).routes.map((r) => r.edge)).toEqual(board.edges.map((e) => e.id));
    }
  });

  it("gives the plugs in the order of the input edges", () => {
    const s = edgeOrderVariant(plugStrategies.spread as unknown as AnyStrategy, "long") as Strategy<"plugs">;
    expect(s.run({ graph: board }).map((p) => p.edge)).toEqual(board.edges.map((e) => e.id));
  });

  it("takes no strategy of a step without a graph", () => {
    expect(edgeOrderVariant(roomStrategies.routes as unknown as AnyStrategy, "long")).toBeUndefined();
  });
});

describe("the repair transform", () => {
  it("leaves no more breaks than its router", () => {
    const s = repairVariant(routerStrategies.straight as unknown as AnyStrategy) as Strategy<"router">;
    const before = checkProperties(board, routerStrategies.straight.run(board), 10_000).length;
    const after = checkProperties(board, s.run(board), 10_000).length;
    expect(before).toBeGreaterThan(0);
    expect(after).toBeLessThan(before);
    expect(repairVariant(plugStrategies.facing as unknown as AnyStrategy)).toBeUndefined();
  });
});

describe("the cost term `linkCost`", () => {
  const count = (linkCost?: number): number => {
    let corners = 0;
    const ways = new WayFinder(board.nodes, linkCost === undefined ? {} : { linkCost });
    for (const e of board.edges) {
      const at = (id: string) => {
        const b = board.nodes.find((n) => n.id === id)!.box;
        return { x: b.x + b.w / 2, y: b.y - 6 };
      };
      corners += ways.corners.path(at(e.source.node), at(e.target.node))?.length ?? 0;
    }
    return corners;
  };

  it("gives ways with fewer corners, and 0 changes nothing", () => {
    expect(count(60)).toBeLessThan(count());
    expect(count(0)).toBe(count());
    expect(count(-5)).toBe(count());
  });
});

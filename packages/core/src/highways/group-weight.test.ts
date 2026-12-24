import { describe, expect, it } from "vitest";
import { STRATEGIES } from "../strategies/builtins.ts";
import { getStrategy } from "../strategies/model.ts";
import { checkPlan, type HighwayPlan } from "./model.ts";
import { box, clustered, flows } from "./fixtures.test-util.ts";
import { groupFactor, groupWeightOf } from "./group-weight.ts";
import type { Graph } from "../model.ts";

/** The highway strategies with the compatibility of FDEB. */
const NAMES = ["fdeb", "hdbscan", "spectral", "resistance"] as const;

const plan = (name: string, graph: Graph, options: object): HighwayPlan => getStrategy(STRATEGIES, "highway", name).run({ graph }, options as never);

/** Six near parallel edges from the left to the right, three of the group `p` and three of the group `q`. Three edges of the group `p` go down, far from the others. */
const two: Graph = {
  nodes: [0, 1, 2, 3, 4, 5].flatMap((i) => [
    { id: `l${i}`, box: box(0, 30 * i) },
    { id: `r${i}`, box: box(600, 30 * i) },
    ...(i < 3
      ? [
          { id: `u${i}`, box: box(1200 + 60 * i, 0) },
          { id: `d${i}`, box: box(1200 + 60 * i, 600) },
        ]
      : []),
  ]),
  edges: [
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ id: `e${i}`, source: { node: `l${i}` }, target: { node: `r${i}` }, data: { collection: i < 3 ? "p" : "q" } })),
    ...[0, 1, 2].map((i) => ({ id: `v${i}`, source: { node: `u${i}` }, target: { node: `d${i}` }, data: { collection: "p" } })),
  ],
};

/** This function gives the groups of the members of each highway. */
const groupsOf = (graph: Graph, made: HighwayPlan): number[] => {
  const group = new Map(graph.edges.map((e) => [e.id, e.data?.["collection"]] as const));
  return made.highways.map((h) => new Set(h.members.map((m) => group.get(m.edge))).size);
};

describe("the group term of the bundling strategies", () => {
  it("scales only a pair of two known groups", () => {
    const edges = [...flows.edges.slice(0, 3), { id: "free", source: { node: "l0" }, target: { node: "r0" } }];
    const f = groupFactor(edges, 0.25)!;
    expect(f(0, 1)).toBe(0.75);
    expect(f(1, 0)).toBe(0.75);
    expect(f(0, 2)).toBe(1);
    expect(f(0, 3)).toBe(1);
    expect(f(3, 3)).toBe(1);
  });

  it("gives no factor for a weight of 0, and holds a weight between 0 and 1", () => {
    expect(groupFactor(flows.edges, 0)).toBeUndefined();
    expect(groupFactor(flows.edges, undefined)).toBeUndefined();
    expect([undefined, NaN, -1, 0.5, 2].map(groupWeightOf)).toEqual([0, 0, 0, 0.5, 1]);
  });

  it.each(NAMES)("changes nothing for %s with a weight of 0, or on a graph with no groups", (name) => {
    for (const graph of [flows, clustered]) expect(plan(name, graph, { groupWeight: 0 })).toEqual(plan(name, graph, {}));
    const bare: Graph = { nodes: two.nodes, edges: two.edges.map(({ data: _, ...e }) => e) };
    expect(plan(name, bare, { groupWeight: 1 })).toEqual(plan(name, bare, {}));
  });

  it.each(NAMES)("splits the mixed bundle of %s with a weight of 1", (name) => {
    // With three edges in a group, the core distance of `hdbscan` reads the second neighbour.
    const own = name === "hdbscan" ? { minSamples: 2 } : {};
    const mixed = plan(name, two, own);
    expect(Math.max(...groupsOf(two, mixed))).toBe(2);
    const split = plan(name, two, { ...own, groupWeight: 1 });
    expect(checkPlan(two, split)).toEqual([]);
    expect(split.highways.length).toBeGreaterThan(0);
    expect(Math.max(...groupsOf(two, split))).toBe(1);
  });

  it("adds the weight to the flow distance of hdbscan", () => {
    const split = plan("hdbscan", two, { minSamples: 2, distance: "flow", groupWeight: 1 });
    expect(split.highways.length).toBeGreaterThan(0);
    expect(Math.max(...groupsOf(two, split))).toBe(1);
  });
});

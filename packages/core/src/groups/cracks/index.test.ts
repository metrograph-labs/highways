import { describe, expect, it } from "vitest";
import { rng } from "../../fixtures.ts";
import { center } from "../../geom.ts";
import type { Graph, Node } from "../../model.ts";
import { fixture, testGroupRule } from "../catalog.test-util.ts";
import { beforeCrack, cheapestCrack, crackGroups } from "./index.ts";

testGroupRule("cracks");

/** This function gives a row-by-row board of boxes with a side of 40 and a step of 60. The text gives the group of each box. */
function board(rows: readonly string[]): { readonly graph: Graph; readonly group: readonly string[] } {
  const group: string[] = [];
  const nodes: Node[] = [];
  rows.forEach((row, y) =>
    [...row].forEach((g, x) => {
      nodes.push({ id: `n${nodes.length}`, box: { x: x * 60, y: y * 60, w: 40, h: 40 } });
      group.push(g);
    }),
  );
  // Each box has an edge to each next box of its group, so a cut of a group cuts edges.
  const width = rows[0]!.length;
  const edges = nodes.flatMap((n, i) =>
    [i % width === width - 1 ? -1 : i + 1, i + width]
      .filter((j) => j >= 0 && j < nodes.length && group[i] === group[j])
      .map((j) => ({ id: `${n.id}-${j}`, source: { node: n.id }, target: { node: `n${j}` } })),
  );
  return { graph: { nodes, edges }, group };
}

const bent = board(["aaaabb", "aaaabb", "aabbbb", "aabbbb"]);
const cutOf = (graph: Graph, options: object): number => {
  const parts = crackGroups(graph, { fanout: 2, cap: 12, ...options }).children;
  const part = new Map(parts.flatMap((s, k) => s.nodes.map((i) => [graph.nodes[i]!.id, k] as const)));
  return graph.edges.filter((e) => part.get(e.source.node) !== part.get(e.target.node)).length;
};

describe("the grouping rule cracks (NAT-029)", () => {
  it("bends around a group that a straight line cuts", () => {
    const parts = crackGroups(bent.graph, { fanout: 2, cap: 12 }).children;
    expect(parts.map((s) => [...new Set(s.nodes.map((i) => bent.group[i]))])).toEqual([["a"], ["b"]]);
    expect(cutOf(bent.graph, {})).toBe(0);
    expect(cutOf(bent.graph, { turns: 0 })).toBeGreaterThan(0);
  });

  it("goes straight when a side step costs more than the edges that it saves", () => {
    expect(cutOf(bent.graph, { lambda: 100 })).toBe(cutOf(bent.graph, { turns: 0 }));
  });

  it("goes through no box when the gaps give a way", () => {
    // The rows have an offset of one half of a step, so each straight line goes through a box.
    const nodes = Array.from({ length: 24 }, (_, i): Node => ({ id: `n${i}`, box: { x: (i % 6) * 60 + ((i / 6) & 1) * 30, y: Math.floor(i / 6) * 60, w: 50, h: 40 } }));
    const list = nodes.map((_, i) => i);
    const crack = cheapestCrack(nodes, list, [], 0, 40, { balance: 0.25, lambda: 0.5, turns: 4 })!;
    nodes.forEach(({ box }) => {
      const place = crack.places[crack.borders.filter((b) => b < box.y + box.h / 2).length]!;
      expect(place <= box.x || place >= box.x + box.w).toBe(true);
    });
  });

  it("keeps the balance and the limit of the side steps for each list of boxes", () => {
    const random = rng(29);
    const whole = (from: number, to: number): number => from + Math.floor(random() * (to - from + 1));
    let found = 0;
    for (let run = 0; run < 200; run++) {
      const nodes = Array.from({ length: whole(4, 40) }, (_, i): Node => ({ id: `n${i}`, box: { x: whole(0, 500), y: whole(0, 500), w: 20, h: 20 } }));
      const list = nodes.map((_, i) => i);
      const pairs = list.slice(1).map((i): [number, number] => [i - 1, i]);
      const [turns, balance] = [whole(0, 8), [0.1, 0.25, 0.4][whole(0, 2)]!];
      const crack = cheapestCrack(nodes, list, pairs, 0, 20, { balance, lambda: 0.5, turns });
      if (!crack) continue;
      found++;
      const low = list.filter((i) => beforeCrack(crack, center(nodes[i]!.box), 0)).length;
      expect(Math.min(low, list.length - low)).toBeGreaterThanOrEqual(Math.ceil(balance * list.length - 1e-9));
      expect(crack.places.filter((p, i) => i > 0 && p !== crack.places[i - 1]).length).toBeLessThanOrEqual(turns);
    }
    expect(found).toBeGreaterThan(150);
  });

  it("cuts fewer edges than its straight form on a clustered board", () => {
    const graph = fixture("small-clustered");
    expect(cutOf(graph, {})).toBeLessThanOrEqual(cutOf(graph, { turns: 0 }));
  });
});

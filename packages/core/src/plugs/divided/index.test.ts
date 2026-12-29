import { describe, expect, it } from "vitest";
import type { Graph, Port, Side } from "../../model.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { facingEnds } from "../facing/index.ts";
import { DIVIDED_PLUG_DEFAULTS, DIVIDED_PLUG_SCHEMA, dividedEnds, leavesFirst } from "./index.ts";

/** A card of 100 by 100 with four far boxes to the east. The edges o0 and o1 leave the card, and the edges i0 and i1 come in. */
function card(ports: readonly Port[] = []): Graph {
  const far = ["i0", "o0", "i1", "o1"].map((id, i) => ({ id: `far-${id}`, box: { x: 400, y: 30 + 6 * i, w: 20, h: 20 } }));
  return {
    nodes: [{ id: "card", box: { x: 0, y: 0, w: 100, h: 100 }, ...(ports.length > 0 ? { ports } : {}) }, ...far],
    edges: far.map(({ id }) => {
      const edge = id.slice(4);
      const own = { node: "card", ...(ports.some((p) => p.id === edge) ? { port: edge } : {}) };
      return edge.startsWith("o") ? { id: edge, source: own, target: { node: id } } : { id: edge, source: { node: id }, target: own };
    }),
  };
}

/** This function gives the heights of the plugs on the card, by the id of the edge. */
const heights = (pairs: ReturnType<typeof dividedEnds>): Record<"i0" | "o0" | "i1" | "o1", number> => Object.fromEntries(pairs.map((p) => [p.edge, p.edge.startsWith("o") ? p.source.point.y : p.target.point.y])) as Record<"i0" | "o0" | "i1" | "o1", number>;

describe("the plug strategy divided (RULE-057)", () => {
  it("puts the two directions on two halves of a side, as the two lanes of a road", () => {
    // The y axis points down. An edge that leaves to the east keeps right, so it is in the lower half.
    const y = heights(dividedEnds({ graph: card() }));
    expect(Math.min(y.o0, y.o1) - Math.max(y.i0, y.i1)).toBeCloseTo(DIVIDED_PLUG_DEFAULTS.gap + DIVIDED_PLUG_DEFAULTS.median, 6);
    expect(y.i1 - y.i0).toBeCloseTo(DIVIDED_PLUG_DEFAULTS.gap, 6);
    expect(y.o1 - y.o0).toBeCloseTo(DIVIDED_PLUG_DEFAULTS.gap, 6);
    const left = heights(dividedEnds({ graph: card() }, { rule: "left" }));
    expect(Math.max(left.o0, left.o1)).toBeLessThan(Math.min(left.i0, left.i1));
  });

  it("knows the half of the edges that leave, at each side and for each rule", () => {
    const first = (rule: "left" | "right"): Side[] => (["north", "east", "south", "west"] as const).filter((s) => leavesFirst(s, rule));
    // A driver to the south has the west on the right side, and a driver to the west has the north there.
    expect(first("right")).toEqual(["south", "west"]);
    expect(first("left")).toEqual(["north", "east"]);
  });

  it("gives the same halves to the two ends of a street, so its two directions do not cross", () => {
    const graph: Graph = {
      nodes: [{ id: "a", box: { x: 0, y: 0, w: 100, h: 100 } }, { id: "b", box: { x: 300, y: 0, w: 100, h: 100 } }],
      edges: [{ id: "go", source: { node: "a" }, target: { node: "b" } }, { id: "back", source: { node: "b" }, target: { node: "a" } }],
    };
    const [go, back] = dividedEnds({ graph }) as [ReturnType<typeof dividedEnds>[0], ReturnType<typeof dividedEnds>[0]];
    expect(go.source.point.y).toBe(go.target.point.y);
    expect(back.source.point.y).toBe(back.target.point.y);
    expect(go.source.point.y - back.source.point.y).toBeCloseTo(20, 6);
  });

  it("does not move a fixed plug, and keeps a plug of a port with a range in its range", () => {
    const ports: Port[] = [
      { id: "o0", side: "east", along: 0.2 },
      { id: "o1", side: "east", range: [0.1, 0.3] },
    ];
    const y = heights(dividedEnds({ graph: card(ports) }));
    expect(y.o0).toBe(20);
    expect(y.o1).toBeGreaterThanOrEqual(10);
    expect(y.o1).toBeLessThanOrEqual(30);
  });

  it("keeps the plugs of facing on a side over the work limit", () => {
    const graph = card();
    expect(dividedEnds({ graph }, { most: 3 })).toEqual(facingEnds({ graph }));
    expect(dividedEnds({ graph }, { most: 4 })).not.toEqual(facingEnds({ graph }));
  });

  it("is an operator of the catalog, and declares each option in its schema", () => {
    const graph = card();
    expect(catalogOperators.divided.run({ graph })).toEqual(dividedEnds({ graph }));
    expect(checkOptions(catalogOperators.divided, DIVIDED_PLUG_DEFAULTS)).toEqual([]);
    expect(Object.keys(DIVIDED_PLUG_SCHEMA).sort()).toEqual(Object.keys(DIVIDED_PLUG_DEFAULTS).sort());
  });
});

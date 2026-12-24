/**
 * The free plugs of each side. The plug strategies that start from the plugs of `facing` and then move the free plugs of one side share this code.
 */
import { center, type Point } from "../geom.ts";
import { fixedPortPoint, nodeIndex, type Edge, type End, type Graph, type Node, type Port, type Side } from "../model.ts";
import { placePlug, type Plug } from "../plugs.ts";
import type { PlugPair } from "../strategies/model.ts";
import { portOfEnd, rangeInterval } from "./range.ts";
import { alongOf, pointAt, roomOf } from "./walls.ts";

/** One edge with two known nodes, and its two plugs. The first item of each pair is the source. */
export interface PlugEnds {
  readonly edge: Edge;
  readonly nodes: readonly [Node, Node];
  readonly plugs: [Plug, Plug];
}

/** One free plug: its edge, its end (0 for the source, 1 for the target), its port and the plug of the far end before any move. */
export interface FreePlug {
  readonly ends: PlugEnds;
  readonly end: 0 | 1;
  readonly port: Port | undefined;
  readonly far: Point;
}

/** The free plugs of one side of one node, in the order of the edges. */
export interface FreeSide {
  readonly node: Node;
  readonly side: Side;
  readonly plugs: FreePlug[];
}

/** This function gives each edge with two known nodes, with the plugs of `facing`, in the order of the edges. */
export function facingPlugEnds(graph: Graph): PlugEnds[] {
  const byId = nodeIndex(graph);
  const out: PlugEnds[] = [];
  for (const edge of graph.edges) {
    const s = byId.get(edge.source.node);
    const t = byId.get(edge.target.node);
    if (!s || !t) continue;
    out.push({ edge, nodes: [s, t], plugs: [placePlug(s, edge.source, center(t.box)), placePlug(t, edge.target, center(s.box))] });
  }
  return out;
}

/** This function gives the side of an outward normal. */
export function sideOfNormal(n: Point): Side {
  if (n.x > 0) return "east";
  if (n.x < 0) return "west";
  return n.y > 0 ? "south" : "north";
}

/** This function gives the end of an edge: 0 is the source, and 1 is the target. */
export const endOf = (edge: Edge, end: 0 | 1): End => (end === 0 ? edge.source : edge.target);

/** This function gives the sides with one free plug or more, in the order of the edges. A plug at a fixed point is not free. */
export function freeSides(list: readonly PlugEnds[]): FreeSide[] {
  const sides = new Map<string, FreeSide>();
  for (const ends of list) {
    for (const end of [0, 1] as const) {
      const node = ends.nodes[end];
      const port = endOf(ends.edge, end);
      if (fixedPortPoint(node, port) !== undefined) continue;
      const side = sideOfNormal(ends.plugs[end].normal);
      const key = JSON.stringify([node.id, side]);
      let known = sides.get(key);
      if (!known) sides.set(key, (known = { node, side, plugs: [] }));
      known.plugs.push({ ends, end, port: portOfEnd(node, port), far: ends.plugs[end === 0 ? 1 : 0].point });
    }
  }
  return [...sides.values()];
}

/** This function gives the interval of each free plug on the axis along its side. The interval is the range of its port, or the side without its corner insets. */
export function plugSpans(side: FreeSide, inset: number): [number, number][] {
  return side.plugs.map((p) => rangeInterval(side.node.box, side.side, p.port, inset) ?? roomOf(side.node.box, side.side, inset));
}

/** This function gives the place of each free plug on the axis along its side. */
export function plugPlaces(side: FreeSide): number[] {
  const along = alongOf(side.side);
  return side.plugs.map((p) => p.ends.plugs[p.end].point[along]);
}

/** This function moves each free plug of a side to its new place on the axis along the side. */
export function movePlugs(side: FreeSide, places: readonly number[]): void {
  side.plugs.forEach((p, i) => {
    p.ends.plugs[p.end] = { point: pointAt(side.node.box, side.side, places[i]!), normal: p.ends.plugs[p.end].normal };
  });
}

/** This function gives the output of a plug strategy: the two plugs of each edge, in the order of the edges. */
export function plugPairs(list: readonly PlugEnds[]): PlugPair[] {
  return list.map(({ edge, plugs }) => ({ edge: edge.id, source: plugs[0], target: plugs[1] }));
}

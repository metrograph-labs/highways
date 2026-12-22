import type { Node } from "./model.ts";
import { CornerGraph, type CornerGraphOptions, type Obstacles } from "./visibility.ts";

/** The counts of one scope of `shareCornerGraphs`: the corner graphs that it made, and the uses of a graph that it already had. */
export interface CornerGraphCounts {
  readonly built: number;
  readonly reused: number;
}

/** The graphs and the counts of the open scope. Out of a scope, each caller makes its own graph. */
let open: { readonly graphs: Map<string, CornerGraph>; built: number; reused: number } | undefined;

/**
 * This function gives the identity of a corner graph: each option that the constructor reads, and the box of each node in order.
 * The constructor reads no other field of a node. Two lists of new node objects with equal boxes thus give one key.
 */
function keyOf(nodes: readonly Node[], o: CornerGraphOptions): string {
  const b = o.bounds;
  const parts: unknown[] = [o.margin, o.k, o.lattice, o.cones, o.joinWork, o.joinRegions, ...(b === undefined ? [""] : [b.x, b.y, b.w, b.h])];
  for (const { box } of nodes) parts.push(box.x, box.y, box.w, box.h);
  return parts.join(",");
}

/**
 * This function gives the corner graph of the nodes. In a scope of `shareCornerGraphs`, an equal graph of the scope is the result.
 * A graph has no state that changes a path: its caches hold only what the boxes give. Thus a shared graph gives the ways of a new one.
 */
export function cornerGraphOf(nodes: readonly Node[], obstacles: Obstacles, options: CornerGraphOptions): CornerGraph {
  if (open === undefined) return new CornerGraph(nodes, obstacles, options);
  const key = keyOf(nodes, options);
  const known = open.graphs.get(key);
  if (known !== undefined) {
    open.reused++;
    return known;
  }
  const graph = new CornerGraph(nodes, obstacles, options);
  open.graphs.set(key, graph);
  open.built++;
  return graph;
}

/**
 * This function runs `run` in a scope where equal corner graphs are one graph. It gives the value of `run` and the counts of the scope.
 * The scope ends with the call, also when `run` throws, so the graphs do not stay in memory. A scope in a scope uses the graphs of the outer one.
 * `run` must be synchronous, and it must not move a box.
 */
export function shareCornerGraphs<T>(run: () => T): { readonly value: T; readonly counts: CornerGraphCounts } {
  const outer = open;
  const scope = outer ?? { graphs: new Map<string, CornerGraph>(), built: 0, reused: 0 };
  const from = { built: scope.built, reused: scope.reused };
  open = scope;
  try {
    const value = run();
    return { value, counts: { built: scope.built - from.built, reused: scope.reused - from.reused } };
  } finally {
    open = outer;
  }
}

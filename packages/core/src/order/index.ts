import { fnv1a32 } from "../bench/screen/hash.ts";
import { byHash } from "../compare.ts";
import { rng } from "../fixtures.ts";
import { center, dist } from "../geom.ts";
import type { Graph, Result, Router } from "../model.ts";
import { defineStrategy, type Strategy } from "../strategies/model.ts";

/**
 * This function gives the graph with its edges in the stable order of WILD-053: by the FNV-1a hash of the id, then by the id.
 * The nodes and the edges do not change. Two orders of the same edges give the same graph.
 * The hash spreads the edges, so the stable order does not favor the edges of one node or one collection.
 */
export function stableOrder(graph: Graph): Graph {
  const edges = graph.edges.map((e) => ({ h: fnv1a32(e.id), e })).sort(byHash).map((x) => x.e);
  return { ...graph, edges };
}

/** An order of the edges: the stable order of WILD-053, the shortest edges first, or the longest edges first. */
export type EdgeOrder = "stable" | "short" | "long";

/** The orders of `EdgeOrder`. */
export const EDGE_ORDERS: readonly EdgeOrder[] = ["stable", "short", "long"];

/**
 * This function gives the graph with its edges in an order of `EdgeOrder`. The nodes and the edges do not change.
 * The length of an edge is the distance between the centers of its two nodes. Edges with equal lengths keep the stable order, so the order of the input has no effect.
 * An edge with an unknown node has the length 0.
 */
export function orderEdges(graph: Graph, order: EdgeOrder): Graph {
  const stable = stableOrder(graph);
  if (order === "stable") return stable;
  const centers = new Map(graph.nodes.map((n) => [n.id, center(n.box)]));
  const lengthOf = (e: Graph["edges"][number]): number => {
    const a = centers.get(e.source.node);
    const b = centers.get(e.target.node);
    return a && b ? dist(a, b) : 0;
  };
  const sign = order === "short" ? 1 : -1;
  const edges = stable.edges
    .map((edge, i) => ({ edge, i, length: lengthOf(edge) }))
    .sort((p, q) => sign * (p.length - q.length) || p.i - q.i)
    .map((x) => x.edge);
  return { ...graph, edges };
}

/** This function gives the items of the edges in the order of the edges of the graph. An item of an unknown edge goes to the end. */
export function inEdgeOrder<T extends { readonly edge: string }>(graph: Graph, items: readonly T[]): T[] {
  const index = new Map(graph.edges.map((e, i) => [e.id, i] as const));
  const at = (item: T): number => index.get(item.edge) ?? Number.MAX_SAFE_INTEGER;
  return [...items].sort((a, b) => at(a) - at(b));
}

/** This function gives the graph with its edges in a random order of the seed. The same graph and seed always give the same order. */
export function shuffleEdges(graph: Graph, seed: number): Graph {
  const edges = [...graph.edges];
  const r = rng(seed);
  for (let i = edges.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [edges[i], edges[j]] = [edges[j]!, edges[i]!];
  }
  return { ...graph, edges };
}

/**
 * This function routes the graph in the stable order of `stableOrder`, with the function `route`.
 * The routes come back in the order of the input edges, so the caller sees no change of order.
 * The bundles, the runs and the levels come from the stable order. Thus each order of the input gives the same data.
 */
export function routeInStableOrder(graph: Graph, route: (graph: Graph) => Result): Result {
  const result = route(stableOrder(graph));
  return { ...result, routes: inEdgeOrder(graph, result.routes) };
}

/** This function gives a router that routes each graph in the stable order of WILD-053. It keeps the name and the `maxNodes` of the router. */
export function withStableOrder(router: Router): Router {
  return { ...router, route: (graph: Graph): Result => routeInStableOrder(graph, (g) => router.route(g)) };
}

/**
 * This function gives a router strategy that runs `strategy` in the stable order of WILD-053. The output does not depend on the order of the input edges.
 * The new strategy has the name `<name>+stable`, and the options and the schema of `strategy`. The strategy `strategy` does not change.
 */
export function stableOrderStrategy<O extends object>(strategy: Strategy<"router", O>): Strategy<"router", O> {
  return defineStrategy<"router", O>({
    step: "router",
    name: `${strategy.name}+stable`,
    describe: `${strategy.describe} The edges go in a stable order: by a hash of their ids.`,
    defaults: { ...strategy.defaults } as O,
    ...(strategy.schema === undefined ? {} : { schema: strategy.schema }),
    ...(strategy.maxNodes === undefined ? {} : { maxNodes: strategy.maxNodes }),
    run: (graph: Graph, options: Readonly<O>): Result => routeInStableOrder(graph, (g) => strategy.run(g, options)),
  });
}

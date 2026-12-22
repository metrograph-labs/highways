import { NEAR_WIDTH, nodeIndex, type Graph, type Route, type Result } from "./model.ts";
import { Obstacles } from "./visibility.ts";
import type { WayFinder } from "./ways.ts";

/**
 * This function gives the route with the field `through` or the field `near`, when it has such boxes. A route with room stays the same object.
 * The field `through` has the ids of the boxes that the route goes through, sorted. The test is the rule `no-pass-through` of `checkProperties`.
 * The field `near` has the ids of the boxes that the route passes nearer than `NEAR_WIDTH` to, sorted (THIN-GAP). It is only on a route that goes through no box.
 * The boxes at the ends of the edge do not count.
 */
function mark(route: Route, ends: (id: string) => boolean, obstacles: Obstacles): Route {
  let through: Set<string> | undefined;
  let near: Set<string> | undefined;
  for (let i = 1; i < route.points.length; i++) {
    obstacles.meets(route.points[i - 1]!, route.points[i]!, NEAR_WIDTH, (n, inside) => {
      if (ends(n.id)) return;
      if (inside) (through ??= new Set<string>()).add(n.id);
      else if (through === undefined) (near ??= new Set<string>()).add(n.id);
    });
  }
  if (through !== undefined) return { ...route, through: [...through].sort() };
  return near === undefined ? route : { ...route, near: [...near].sort() };
}

/**
 * This function gives the routes with the field `through` on each route that goes through a box (CORNER-REACH).
 * A route that goes through no box, but passes nearer than `NEAR_WIDTH` to a box, gets the field `near` (THIN-GAP).
 * A route with room stays the same object, so it keeps its bytes.
 * Without such a route, the function gives the same array.
 * A route whose edge or nodes are not in the graph stays the same. An inner route has its own frame, so `frameRoutes` marks it with `markRoute`.
 */
export function markThrough(graph: Graph, routes: Route[], obstacles: Obstacles): Route[] {
  const nodes = nodeIndex(graph);
  const edges = new Map(graph.edges.map((e) => [e.id, e] as const));
  let out: Route[] | undefined;
  routes.forEach((route, i) => {
    const edge = edges.get(route.edge);
    if (!edge || !nodes.has(edge.source.node) || !nodes.has(edge.target.node)) return;
    const marked = mark(route, (id) => id === edge.source.node || id === edge.target.node, obstacles);
    if (marked !== route) (out ??= [...routes])[i] = marked;
  });
  return out ?? routes;
}

/**
 * This function gives the routes with the field `through`, as `markThrough` does, with a new index of the boxes of the graph (UNMARKED-THROUGH).
 * A router with no index of its own uses it, for example `straight` and `plugs`. Their routes go through boxes by design, and the record tells it.
 */
export function markBoard(graph: Graph, routes: Route[]): Route[] {
  if (routes.length === 0) return routes;
  let size = 0;
  for (const n of graph.nodes) size += Math.max(n.box.w, n.box.h);
  return markThrough(graph, routes, new Obstacles(graph.nodes, Math.max(180, (2 * size) / Math.max(1, graph.nodes.length))));
}

/**
 * This function gives the route with the field `through`, when it goes through a box that `ends` does not name.
 * Else it gives the route with the field `near`, when it passes nearer than `NEAR_WIDTH` to such a box. A route with room stays the same object.
 */
export function markRoute(route: Route, obstacles: Obstacles, ends: (id: string) => boolean): Route {
  return mark(route, ends, obstacles);
}

/** This function gives the field `joinStopped` of a result, when the limit of the work stopped the join of the corner graph. */
export function joinNote(ways: WayFinder): { readonly joinStopped?: true } {
  return ways.corners.joinStopped ? { joinStopped: true } : {};
}

/** This function gives the fields `through` and `near` of each route of `source` to the route of its edge in `routes`. */
export function keepThrough(source: Result, routes: Route[]): Route[] {
  const marked = new Map<string, Pick<Route, "through" | "near">>();
  for (const r of source.routes) {
    if (r.through !== undefined) marked.set(r.edge, { through: r.through });
    else if (r.near !== undefined) marked.set(r.edge, { near: r.near });
  }
  if (marked.size === 0) return routes;
  return routes.map((r) => {
    const fields = marked.get(r.edge);
    return fields === undefined ? r : { ...r, ...fields };
  });
}

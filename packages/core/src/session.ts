import { grow } from "@mark1russell7/layout-contract";
import { segmentBoxDistance, type Box } from "./geom.ts";
import type { Edge, Graph, GroupRule, Node, Result, Route, Router, RouterSession } from "./model.ts";

/** The message of the error that a session throws for a route or an update after `dispose`. */
export const DISPOSED = "The session is disposed. Make a new session.";

/**
 * This function gives a session with no kept work. Each `route(edges)` is one whole `router.route({ ...graph, edges })`.
 * `routerSession` gives it for a router without the method `session`. A router gives it for a copy that has a different `route`.
 */
export function plainSession(router: Router, graph: Graph): RouterSession {
  let held: { readonly router: Router; readonly graph: Graph } | undefined = { router, graph };
  return {
    route(edges: readonly Edge[]): Result {
      if (held === undefined) throw new Error(DISPOSED);
      return held.router.route({ ...held.graph, edges });
    },
    update(nodes: readonly Node[]): void {
      if (held === undefined) throw new Error(DISPOSED);
      held = { router: held.router, graph: { ...held.graph, nodes } };
    },
    dispose(): void {
      held = undefined;
    },
  };
}

/**
 * This function tells if two values of a graph are the same. It compares plain objects and lists by their fields, and each other object by its identity.
 * So two `Set` objects count as different, also with the same content. An edge that is routed again is no fault, and a lost change is one. A cycle is correct input.
 */
export function sameValue(a: unknown, b: unknown, open: Map<object, object> = new Map()): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  // The two values are in a cycle, and their first comparison is still in work.
  if (open.get(a) === b) return true;
  const form: unknown = Object.getPrototypeOf(a);
  if (form !== Object.getPrototypeOf(b) || (form !== Object.prototype && form !== Array.prototype && form !== null)) return false;
  open.set(a, b);
  const [x, y] = [a as Readonly<Record<string, unknown>>, b as Readonly<Record<string, unknown>>];
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((key) => Object.hasOwn(y, key) && sameValue(x[key], y[key], open));
}

/** This function tells if two nodes are the same for a router: the same id, box, parent, plugs and other data. */
function sameNode(a: Node, b: Node): boolean {
  return sameValue(a, b);
}

/** This function tells if two lists have the same nodes in the same order. */
export function sameNodes(a: readonly Node[], b: readonly Node[]): boolean {
  return a === b || (a.length === b.length && a.every((node, i) => sameNode(node, b[i]!)));
}

/** This function gives the box that a route keeps away from: the box of the node with its margin (`Node.margin`). */
export const roomOf = (node: Node): Box => (node.margin === undefined ? node.box : grow(node.box, node.margin));

/** The nodes that are different after a change, and the boxes that they had and have. */
export interface NodeChange {
  /** The ids of the nodes that are new, went away or have different data. */
  readonly ids: ReadonlySet<string>;
  /** The old and the new box of each different node, with its margin. */
  readonly boxes: readonly Box[];
}

/** This function gives the nodes that are different between two lists of nodes. The order of a list does not matter. */
export function nodeChange(before: readonly Node[], after: readonly Node[]): NodeChange {
  const was = new Map(before.map((node) => [node.id, node]));
  const is = new Set(after.map((node) => node.id));
  const ids = new Set<string>();
  const boxes: Box[] = [];
  for (const node of after) {
    const old = was.get(node.id);
    if (old !== undefined && sameNode(old, node)) continue;
    ids.add(node.id);
    boxes.push(roomOf(node));
    if (old !== undefined) boxes.push(roomOf(old));
  }
  for (const node of before) {
    if (is.has(node.id)) continue;
    ids.add(node.id);
    boxes.push(roomOf(node));
  }
  return { ids, boxes };
}

/** The input of `edgesToReroute`. */
export interface RerouteInput {
  /** The nodes of the routes of before. */
  readonly before: readonly Node[];
  /** The nodes after the change. */
  readonly after: readonly Node[];
  /** The edges of the picture. */
  readonly edges: readonly Edge[];
  /** The routes of before. An edge with no route here needs a route. */
  readonly routes: readonly Pick<Route, "edge" | "points">[];
  /**
   * The rule of the edges that share their ways. When one edge of a key needs a new route, each edge of that key gets one.
   * Give it for a router with shared ways, so that a trunk stays whole. Without it, each edge is alone.
   */
  readonly key?: GroupRule;
  /** The distance at which a route is near a box. The default is 10, twice the margin of the routers. */
  readonly margin?: number;
}

/**
 * This function gives the edges that need a new route after a change of some nodes, in the order of `edges`. Each other edge can keep its route.
 *
 * A node is different when it is new, when it went away, or when its data changed. An edge is in the result in each of these cases:
 *
 * - The edge has no route of before.
 * - A node at an end of the edge is different.
 * - The route of before goes near the old box or near the new box of a different node. The margin of a node (`Node.margin`) is a part of its box here.
 *
 * An edge that is far from each different node keeps its route, although a shorter way through a free place can exist.
 */
export function edgesToReroute(input: RerouteInput): Edge[] {
  const { before, after, edges, key, margin = 10 } = input;
  const { ids: moved, boxes } = nodeChange(before, after);
  const routes = new Map(input.routes.map((route) => [route.edge, route.points]));
  const near = (points: Route["points"]): boolean => boxes.some((box) => points.some((p, i) => segmentBoxDistance(points[Math.max(0, i - 1)]!, p, box) <= margin));
  const wanted = new Set<Edge>();
  const keys = new Set<string>();
  for (const edge of edges) {
    const points = routes.get(edge.id);
    if (points !== undefined && !moved.has(edge.source.node) && !moved.has(edge.target.node) && !near(points)) continue;
    wanted.add(edge);
    const group = key?.(edge);
    if (group !== undefined) keys.add(group);
  }
  return edges.filter((edge) => {
    if (wanted.has(edge)) return true;
    const group = keys.size === 0 ? undefined : key?.(edge);
    return group !== undefined && keys.has(group);
  });
}

/**
 * This function gives a session of the router on the nodes of the graph.
 * A caller that routes a few edges among the same nodes many times makes one session, and routes each set of edges with it.
 *
 * - A router with the method `session` gives its own session. The router `corners` keeps its obstacles and its corner graph there.
 * - Each other router gets a session with no kept work: each `route(edges)` is one whole `router.route({ ...graph, edges })`.
 *
 * `session.route(edges)` gives the same result as `router.route({ ...graph, edges })` for each router.
 * The session holds a snapshot of the nodes. After a change of a node, for example of its box, `session.update(nodes)` gives it the new nodes.
 */
export function routerSession(router: Router, graph: Graph): RouterSession {
  return router.session === undefined ? plainSession(router, graph) : router.session(graph);
}

import { laneRoom, withLaneRoom } from "./lane-room.ts";
import { framesOf, nodeIndex, outerGraph, type Bundle, type Edge, type Graph, type GroupRule, type LaneRoom, type Result, type Route, type Router, type SharedRun } from "./model.ts";
import { edgesToReroute, nodeChange, roomOf, sameNodes } from "./session.ts";
import { Obstacles } from "./visibility.ts";

/**
 * The two modes of `reroute`.
 *
 * - `incremental` (the default) routes only the edges that the change touches. Each other route stays the same object.
 * - `full` routes each edge again, as `router.route(after)` does. A host starts it at a quiet time, because many small changes can leave a route that is no longer the best one.
 */
export type RerouteMode = "incremental" | "full";

/** The input of `reroute`. */
export interface RerouteChange {
  /** The graph of the last result. */
  readonly before: Graph;
  /** The last result: of the router, or of a call of `reroute`. */
  readonly last: Result;
  /** The graph after the change. */
  readonly after: Graph;
  /** The mode. The default is `incremental`. */
  readonly mode?: RerouteMode;
  /**
   * The rule of the edges that share their ways. Give the rule of the router, so that a new edge joins the trunk of its key.
   * Without it, only the runs and the bundles of the last result tie the edges together.
   */
  readonly key?: GroupRule;
  /** The distance at which a route is near a box. `edgesToReroute` reads it. */
  readonly margin?: number;
}

/** The answer of `reroute`. */
export interface Rerouted {
  /** The result for the graph after the change. */
  readonly result: Result;
  /** The ids of the edges that the router routed again, in the order of the edges. Each other route is the one of the last result. */
  readonly routed: readonly string[];
}

/** This function tells if two edges are the same for a router: the same ends and the same data. */
const sameEdge = (a: Edge, b: Edge): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * This function gives the edges that a change touches: the edges of `edgesToReroute`, and the edges with different ends or data.
 * It adds each edge that shares a way with one of them. So a run, a bundle or a key does not break into two parts. When one of its edges needs a new route or went away, each of its edges gets a new route.
 */
function touchedEdges({ before, last, after, key, margin }: RerouteChange): Edge[] {
  const was = new Map(before.edges.map((edge) => [edge.id, edge]));
  const is = new Map(after.edges.map((edge) => [edge.id, edge]));
  const kept = last.routes.filter(({ edge }) => {
    const [old, now] = [was.get(edge), is.get(edge)];
    return old !== undefined && now !== undefined && sameEdge(old, now);
  });
  // The router gave no route to these edges, and the edges did not change. So only a different node can give them a route.
  const routed = new Set(last.routes.map((route) => route.edge));
  const waits = new Set(after.edges.filter((edge) => !routed.has(edge.id) && was.has(edge.id) && sameEdge(was.get(edge.id)!, edge)).map((edge) => edge.id));
  const todo = edgesToReroute({ before: before.nodes, after: after.nodes, edges: after.edges.filter((edge) => !waits.has(edge.id)), routes: kept, ...(margin === undefined ? {} : { margin }) }).map((edge) => edge.id);
  for (const id of was.keys()) if (!is.has(id)) todo.push(id);
  const moved = nodeChange(before.nodes, after.nodes).ids.size > 0;
  if (moved) {
    // A route through a box had no clear way. Each change of a node can open one, also far from the route.
    // The field also names a frame that holds an end of the edge. The route must cross the wall of that frame, so such a frame is no reason.
    const byId = nodeIndex(after);
    for (const { edge, through } of kept) {
      if (through === undefined) continue;
      const { source, target } = is.get(edge)!;
      const around = new Set([...framesOf(byId, source.node), ...framesOf(byId, target.node)]);
      if (through.some((id) => !around.has(id))) todo.push(edge);
    }
    // An outer edge with no route can get one now, and then it joins the trunk of its key.
    if (waits.size > 0) for (const edge of outerGraph(after).edges) if (waits.has(edge.id)) todo.push(edge.id);
  }

  // The sets of edges that stay together. An edge with a different key is in the set of its old key and in the set of its new key.
  const ties: (readonly string[])[] = [...(last.bundles ?? []), ...(last.runs ?? [])].map((way) => way.edges);
  if (key !== undefined) {
    const keys = new Map<string, string[]>();
    for (const edge of [...before.edges, ...after.edges]) {
      const group = key(edge);
      if (group === undefined) continue;
      const list = keys.get(group);
      if (list === undefined) keys.set(group, [edge.id]);
      else list.push(edge.id);
    }
    ties.push(...keys.values());
  }
  const tiesOf = new Map<string, number[]>();
  ties.forEach((ids, i) => {
    for (const id of ids) {
      const list = tiesOf.get(id);
      if (list === undefined) tiesOf.set(id, [i]);
      else list.push(i);
    }
  });
  const touched = new Set(todo);
  const read = new Set<number>();
  // The list grows in the loop: each new edge brings the sets that it is in.
  for (const id of touched)
    for (const i of tiesOf.get(id) ?? []) {
      if (read.has(i)) continue;
      read.add(i);
      for (const other of ties[i]!) touched.add(other);
    }
  // An inner edge with a plug of its frame is not in the outer graph. It shares no trunk, and many routers give it no route. So it does not touch its key.
  if (moved) for (const id of waits) touched.add(id);
  return after.edges.filter((edge) => touched.has(edge.id));
}

/** This function gives the smaller room of each side. */
const lessRoom = (a: LaneRoom, b: LaneRoom): LaneRoom => ({ left: Math.min(a.left, b.left), right: Math.min(a.right, b.right) });

/** This function puts the new shared ways after the kept ones. A router numbers its ways from 0 in each call, so a new way with the id of a kept way gets a free id. */
function joined<T extends SharedRun | Bundle>(kept: readonly T[], fresh: readonly T[]): T[] {
  const ids = new Set(kept.map((way) => way.id));
  return [
    ...kept,
    ...fresh.map((way) => {
      let id = way.id;
      for (let n = 1; ids.has(id); n++) id = `${way.id}.${n}`;
      ids.add(id);
      return id === way.id ? way : { ...way, id };
    }),
  ];
}

/**
 * This function routes a graph after a change, from the last result. In the mode `incremental`, the router sees only the edges that the change touches:
 *
 * - An edge that is new, has different ends or has different data.
 * - An edge with an end at a different node (`edgesToReroute`).
 * - An edge whose route goes near the old or the new box of a different node (`edgesToReroute`).
 * - An edge whose route goes through a box (`Route.through`), when a node is different. The change can open a clear way for it. A frame that holds an end does not count.
 * - An edge with no route in the last result, when a node is different. The change can give it a route.
 * - An edge that shares a run, a bundle or a key with one of these edges. Thus a trunk stays whole.
 *
 * Each other route is the same object as in the last result, so a renderer can skip it. The same input gives the same answer.
 * When nothing changed, the result is the last result. When the change touches each edge, the result is the one of the mode `full`.
 *
 * The router does not see the kept edges. So a rule over all edges of one side of a node does not hold between a kept edge and a new one. An example is `plugGap`.
 * For such a router, use the mode `full` when edges come or go.
 *
 * A kept run or bundle with the field `room` reads the changed boxes, so its room only gets smaller. The mode `full` also gives more room back.
 * The zoom levels of a result stand for all its routes. Thus a result with kept routes and new routes has no field `levels`, and the mode `full` makes them.
 */
export function reroute(router: Router, change: RerouteChange): Rerouted {
  const { before, last, after, mode = "incremental" } = change;
  const whole = (): Rerouted => ({ result: router.route(after), routed: after.edges.map((edge) => edge.id) });
  if (mode === "full") return whole();
  const edges = touchedEdges(change);
  const same = edges.length === 0 && before.edges.length === after.edges.length && before.edges.every((edge, i) => edge.id === after.edges[i]!.id);
  if (same && sameNodes(before.nodes, after.nodes)) return { result: last, routed: [] };
  if (edges.length === after.edges.length) return whole();

  const { ids } = nodeChange(before.nodes, after.nodes);
  // With a different node and no edge to route, the router still reads the nodes. So a wrong node gives the same error as in the mode `full`.
  const fresh: Result = edges.length === 0 && ids.size === 0 ? { routes: [] } : router.route({ ...after, edges });
  const routed = new Set(edges.map((edge) => edge.id));
  // An edge that went away is not in this set, so a run of such edges only goes away too.
  const kept = new Set(after.edges.filter((edge) => !routed.has(edge.id)).map((edge) => edge.id));
  const stays = (way: SharedRun | Bundle): boolean => way.edges.every((id) => kept.has(id));
  const places = new Map<string, Route>();
  for (const route of last.routes) if (kept.has(route.edge)) places.set(route.edge, route);
  for (const route of fresh.routes) places.set(route.edge, route);
  const routes = after.edges.flatMap((edge) => places.get(edge.id) ?? []);

  // The room of before counts each box that did not change. So only the new boxes can make it smaller.
  const changed = after.nodes.filter((node) => ids.has(node.id));
  const obstacles = changed.length === 0 ? undefined : new Obstacles(changed.map((node) => ({ ...node, box: roomOf(node) })), 180);
  const runs = last.runs?.filter(stays);
  const roomy = runs === undefined || obstacles === undefined ? runs : withLaneRoom(runs, obstacles).map((run, i) => (runs[i]!.room === undefined ? runs[i]! : { ...run, room: lessRoom(runs[i]!.room!, run.room!) }));
  const bundles = last.bundles?.filter(stays).map((bundle) => (bundle.room === undefined || obstacles === undefined ? bundle : { ...bundle, room: lessRoom(bundle.room, laneRoom(bundle.trunk, obstacles)) }));
  return {
    result: {
      routes,
      ...(bundles !== undefined || fresh.bundles !== undefined ? { bundles: joined(bundles ?? [], fresh.bundles ?? []) } : {}),
      ...(roomy !== undefined || fresh.runs !== undefined ? { runs: joined(roomy ?? [], fresh.runs ?? []) } : {}),
      ...(last.joinStopped === true || fresh.joinStopped === true ? { joinStopped: true } : {}),
    },
    routed: [...routed],
  };
}

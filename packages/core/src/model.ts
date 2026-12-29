import { portPoint, type Margin, type Region } from "@mark1russell7/layout-contract";
import type { Box, Point } from "./geom.ts";

/** A side of a node box. */
export type Side = "north" | "east" | "south" | "west";

/**
 * A plug of a node: a place where edges go into the node.
 * A plug with `at` is fixed. The router does not move it. A plug with `side` and `along` is fixed too.
 * Another plug is free: the router places it.
 */
export interface Port {
  /** The id of the plug. An end of an edge names it. */
  readonly id: string;
  /** This point is the fixed place of the plug, relative to the top-left corner of the node box. */
  readonly at?: Point;
  /** This side is where a free plug goes. Without it, the router picks the side. */
  readonly side?: Side;
  /**
   * This fraction from 0 to 1 fixes the plug on its `side`. The plug is at the side start plus `along` times the side length.
   * The start of `north` and `south` is the left end. The start of `east` and `west` is the top end.
   * A plug with `along` needs a `side` and has no `at`. `resolvePorts` throws a `RangeError` for a bad value.
   */
  readonly along?: number;
  /**
   * This interval of the side holds a free plug of the port (PORT-RANGE). Its values go from 0 to 1, as the values of `along`.
   * Each plug rule and `fixPorts` keep the plug in this interval, and keep the order and the gap of the rule.
   * When the interval is too short for the gap, the gap shrinks evenly. A fixed plug does not read the range.
   * `resolvePorts` throws a `RangeError` for a bad range.
   */
  readonly range?: readonly [number, number];
  /**
   * This length is the height of the row of the port on its card, along the wall (PLUG-ROW-GAP). The row is centered on the plug.
   * The plug rules `spread` and `leaders` read it. Two neighbor plugs stay as far apart as the mean of their rows, and a free plug leaves the row of a fixed plug.
   * The plug rule `assign` uses the tallest row of a wall as the least gap of that wall.
   * When the wall has too little room, the distances shrink evenly. The other plug rules do not read it.
   * `resolvePorts` throws a `RangeError` for a bad height.
   */
  readonly rowHeight?: number;
}

/** A node: a box that routes must not go through. */
export interface Node {
  /** The id of the node. */
  readonly id: string;
  /** The box of the node, in absolute coordinates. */
  readonly box: Box;
  /** The plugs of the node. */
  readonly ports?: readonly Port[];
  /** This data is free for the grouping rules of the nodes. The rule `keys` reads the string `data.group` by default. */
  readonly data?: Readonly<Record<string, unknown>>;
  /**
   * This id names the frame node that holds the node. A frame is a node that another node names as its parent.
   *
   * An edge from a plug of a frame to a node in the frame is an inner edge (`splitFrames`). The router `corners` routes it inside the frame.
   * An edge between two nodes in one frame, at any depths, is an inner edge of their nearest common frame. No end of such an edge is a plug of a frame.
   * A parent that names no node, or a cycle of parents, makes each router throw a `RangeError`.
   */
  readonly parent?: string;
  /**
   * The true shape of the node, relative to the top-left corner of its box. It lies inside the box.
   * The routers read only the box. The router `corners` with `trueShapes` also reads the shape: its ways go around it.
   * The measure `through` reads a circle (`segmentThroughShape` of the contract). It reads the box of each other shape.
   */
  readonly shape?: Region;
  /**
   * The ring around the box: one distance, or a distance for each side (`top`, `right`, `bottom`, `left`). No route goes into it, apart from the stub of a plug.
   * The stub leaves the box at a right angle. The `margin` of the options of a router counts from the ring. The default is 0.
   * A ring gives way to a box: when the rings of near boxes close each way, they shrink until a lane fits (`routeRings`).
   */
  readonly margin?: Margin;
  /**
   * The orbit: a soft ring around the box that stays mostly clear, one distance or a distance for each side, as in the contract.
   * It is a cost and not a rule. The router `around` reads it: a way of another edge goes into the ring only when the way around costs more.
   * Each other router ignores it.
   */
  readonly orbit?: Margin;
}

/** One end of an edge: a node, and optionally one plug of that node. */
export interface End {
  /** The id of the node. */
  readonly node: string;
  /** The id of the plug. Without it, the router places the end. */
  readonly port?: string;
}

/** An edge between two nodes. `data` is free for the grouping rules. */
export interface Edge {
  /** The id of the edge. */
  readonly id: string;
  /** The end where the edge starts. */
  readonly source: End;
  /** The end where the edge stops. */
  readonly target: End;
  /** The free data of the edge. The grouping rules read it. */
  readonly data?: Readonly<Record<string, unknown>>;
}

/**
 * The width of a drawn route, in units of the board, for the field `Route.near` (THIN-GAP).
 * A renderer draws a route in screen pixels at each zoom. So this width is a stated unit, not the drawn pixel.
 */
export const NEAR_WIDTH = 1.1;

/** The input of a router. */
export interface Graph {
  /** The nodes of the graph. */
  readonly nodes: readonly Node[];
  /** The edges between the nodes. */
  readonly edges: readonly Edge[];
}

/** The route of one edge: a polyline from the source plug to the target plug, in absolute coordinates. */
export interface Route {
  /** The id of the edge. */
  readonly edge: string;
  /** The points of the polyline, from the source plug to the target plug. */
  readonly points: readonly Point[];
  /** The ids of the boxes that this route goes through, sorted. A route with no way gets this field. A clean route does not have it. An inner route reads the boxes of its room. */
  readonly through?: readonly string[];
  /**
   * The ids of the boxes that this route passes nearer than `NEAR_WIDTH` to, sorted (THIN-GAP). Only a route with no `through` gets this field.
   * Such a route goes through no box, but its drawn line can cover the wall of a box. A route with room does not have the field.
   */
  readonly near?: readonly string[];
  /** This id names the frame of an inner route: the route stays inside the box of that node. An outer route has no frame. */
  readonly frame?: string;
  /** This flag marks a lane that stays outside the room of its shared way, because the room cannot hold the lanes at the smallest distance. `laneRoutes` and `pullApart` give it. */
  readonly outOfRoom?: true;
}

/** The free room beside a shared way, in units of the board. Left is on the left of the way, from its first point to its last. The y axis points down. */
export interface LaneRoom {
  /** The free room on the left of the way. */
  readonly left: number;
  /** The free room on the right of the way. */
  readonly right: number;
}

/**
 * One zoom level of a result. Each shown item is a node or a group of nodes.
 * Each link joins two shown items and carries the count of the edges that it stands for.
 */
export interface Level {
  /** The depth of the level in the tree of sections. The root has the depth 0. */
  readonly depth: number;
  /** The shown items of the level. */
  readonly items: readonly LevelItem[];
  /** The links between the shown items. */
  readonly links: readonly LevelLink[];
}

/** A shown item of a level: one node, or a group that stands for its nodes. */
export interface LevelItem {
  /** The id of the item: the id of its node or of its group. */
  readonly id: string;
  /** The box that the item takes. */
  readonly box: Box;
  /** The ids of the nodes that the item stands for. */
  readonly nodes: readonly string[];
}

/** A link of a level: the edges between two shown items, drawn as one path. */
export interface LevelLink {
  /** The id of the item where the link starts. */
  readonly source: string;
  /** The id of the item where the link stops. */
  readonly target: string;
  /** The number of edges that the link stands for. */
  readonly count: number;
  /** The points of the path of the link. */
  readonly points: readonly Point[];
  /**
   * The ids of the items of the level that this link goes through, sorted. A clean link does not have the field.
   * The two ends do not count. An item whose box holds a whole end does not count either, because each way goes through it.
   */
  readonly through?: readonly string[];
}

/** The output of a router. `levels` is present when the router makes zoom levels. */
export interface Result {
  /** The route of each edge. */
  readonly routes: readonly Route[];
  /** The zoom levels, if the router makes them. */
  readonly levels?: readonly Level[];
  /** The bundles of edges, if the router makes them. */
  readonly bundles?: readonly Bundle[];
  /** The stretches of way that several routes share, if the router gives them. */
  readonly runs?: readonly SharedRun[];
  /** This flag tells that the limit of the work stopped the join of the corner graph. Then a route can miss a way that exists. */
  readonly joinStopped?: true;
}

/**
 * A bundle: edges from one node that share one plug and one trunk. Then the edges fan out to their targets.
 * A renderer draws a bundle as one fat edge with a count, or as one lane for each edge.
 */
export interface Bundle {
  /** The id of the bundle. */
  readonly id: string;
  /** The key that the grouping rule gave each edge of the bundle. */
  readonly key: string;
  /** The node where the edges share their plug. */
  readonly node: string;
  /** The edges in lane order. Lane 0 turns most to the left of the trunk, in a frame with the y axis down. */
  readonly edges: readonly string[];
  /** The shared start of each route of the bundle, from the plug to the split point. */
  readonly trunk: readonly Point[];
  /** The free room on each side of this way, from `laneRoom`. A router that knows its boxes gives it. Without it, the lanes take their full width. */
  readonly room?: LaneRoom;
}

/**
 * A stretch of way that several routes share, with the same points. Each route of `edges` has `points` in it,
 * in this order or in the reverse order. A renderer draws a run as one fat line, or as one lane for each edge.
 */
export interface SharedRun {
  /** The id of the run. */
  readonly id: string;
  /** The key of the grouping rule of the edges. */
  readonly key: string;
  /** The points of the shared way. */
  readonly points: readonly Point[];
  /** The edges in lane order. Lane 0 is on the left of the run, from its first point to its last. The y axis points down. */
  readonly edges: readonly string[];
  /** The free room on each side of this way, from `laneRoom`. A router that knows its boxes gives it. Without it, the lanes take their full width. */
  readonly room?: LaneRoom;
}

/** A grouping rule gives each edge a key. The edges from one plug with one key make a bundle. An edge without a key stays alone. */
export type GroupRule = (edge: Edge) => string | undefined;

/**
 * A session of a router on the nodes of one graph. It routes many sets of edges among the same nodes.
 * The session holds a snapshot of the nodes. After a change of a node, for example of its box, give the new nodes to `update`.
 */
export interface RouterSession {
  /**
   * This method gives the result of `router.route({ ...graph, edges })`, where `graph` is the graph of the session.
   * The routes, their points and the notes of the result are the same. After `dispose`, the method throws an `Error`.
   */
  route(edges: readonly Edge[]): Result;
  /**
   * This method gives the session new nodes: the whole list, with the nodes that moved, the new nodes and no node that went away.
   * Each later `route` gives the result of a new session on these nodes. The method keeps the work of before when no node is different.
   * For bad nodes, a session with kept work throws here and keeps the nodes of before. A session with no kept work throws at the next `route`.
   * After `dispose`, the method throws an `Error`.
   *
   * `edgesToReroute` tells which edges need a new route after the update.
   */
  update(nodes: readonly Node[]): void;
  /** This method releases the data that the session holds. A second call does nothing. */
  dispose(): void;
}

/** A router: a strategy with a name. The same input must give the same result. */
export interface Router {
  /** The name of the router. */
  readonly name: string;
  /** The benchmark skips a fixture with more nodes than this. Without it, the router takes each fixture. */
  readonly maxNodes?: number;
  route(graph: Graph): Result;
  /**
   * This method makes a session on the nodes of `graph`. The session keeps the work that depends only on the nodes.
   * `session.route(edges)` gives the same result as `route({ ...graph, edges })`. The session does not read the edges of `graph`.
   *
   * The session holds a snapshot of the nodes. `session.update(nodes)` gives it a new one.
   * The method throws the error that `route` throws for the nodes, for example a `RangeError` for a bad plug.
   *
   * A router without this method gets a session from `routerSession`.
   * A copy of a router with a different `route` must replace this method, or it must not keep it.
   */
  session?(graph: Graph): RouterSession;
}

/** This function gives a map from the id of each node to the node. */
export function nodeIndex(g: Graph): Map<string, Node> {
  const m = new Map<string, Node>();
  for (const n of g.nodes) m.set(n.id, n);
  return m;
}

/** The names of the sides in `@mark1russell7/layout-contract`. */
const CONTRACT_SIDE = { north: "top", east: "right", south: "bottom", west: "left" } as const;

/**
 * This function gives the place of a fixed plug, relative to the top-left corner of the node box, or `undefined` for a free plug.
 * A plug with `at` gives `at`. A plug with `side` and `along` gives the point of `portPoint` of `@mark1russell7/layout-contract`.
 */
export function portOffset(box: Box, port: Port): Point | undefined {
  if (port.at !== undefined) return port.at;
  if (port.side === undefined || port.along === undefined) return undefined;
  return portPoint(box, { id: port.id, side: CONTRACT_SIDE[port.side], along: port.along });
}

/**
 * This function throws a `RangeError` when the `along` of a plug is bad: not finite, outside 0 to 1, without `side` or with `at`.
 * It also throws a `RangeError` for a bad `rowHeight`, and for a bad `range` of a plug. A bad range has a value that is not finite or is outside 0 to 1, or a start after its end.
 */
export function checkPort(node: Node, port: Port): void {
  const at = `The plug "${port.id}" of the node "${node.id}"`;
  if (port.range !== undefined) {
    const r: unknown = port.range;
    if (!Array.isArray(r) || r.length !== 2 || !r.every((v) => typeof v === "number" && Number.isFinite(v)))
      throw new RangeError(`${at} has the range ${JSON.stringify(r)}. It must be two finite numbers.`);
    const [lo, hi] = r as [number, number];
    if (lo < 0 || hi > 1) throw new RangeError(`${at} has the range [${lo}, ${hi}]. It must be in the side, from 0 to 1.`);
    if (lo > hi) throw new RangeError(`${at} has the range [${lo}, ${hi}]. Its start must not be after its end.`);
  }
  if (port.rowHeight !== undefined && (typeof port.rowHeight !== "number" || !Number.isFinite(port.rowHeight) || port.rowHeight < 0))
    throw new RangeError(`${at} has the row height ${String(port.rowHeight)}. It must be a finite number that is not negative.`);
  if (port.along === undefined) return;
  if (typeof port.along !== "number" || !Number.isFinite(port.along) || port.along < 0 || port.along > 1)
    throw new RangeError(`${at} has the along value ${String(port.along)}. It must be a finite number from 0 to 1.`);
  if (port.side === undefined) throw new RangeError(`${at} has an along value and no side. A plug with along needs a side.`);
  if (port.at !== undefined) throw new RangeError(`${at} has an along value and an at point. Give one of the two.`);
}

/**
 * This function checks the plugs of a graph, and gives each plug with `side` and `along` a fixed `at`. The plug keeps its `side`.
 * Each router calls it at the start of `route`, so all routers agree. A graph without `along` comes back as the same object.
 * It throws a `RangeError` for a bad `along` or a bad `range` (`checkPort`).
 */
export function resolvePorts(graph: Graph): Graph {
  let found = false;
  for (const n of graph.nodes)
    for (const p of n.ports ?? []) {
      checkPort(n, p);
      if (p.along !== undefined) found = true;
    }
  if (!found) return graph;
  const nodes = graph.nodes.map((n): Node => {
    if (!n.ports?.some((p) => p.along !== undefined)) return n;
    const ports = n.ports.map((p): Port => {
      if (p.along === undefined) return p;
      return { id: p.id, side: p.side!, at: portOffset(n.box, p)! };
    });
    return { ...n, ports };
  });
  return { ...graph, nodes };
}

/** This function gives the absolute place of a fixed plug, or `undefined` for a free plug or no plug. A plug with `side` and `along` is fixed. */
export function fixedPortPoint(node: Node, end: End): Point | undefined {
  if (end.port === undefined) return undefined;
  const p = node.ports?.find((q) => q.id === end.port);
  const at = p === undefined ? undefined : portOffset(node.box, p);
  if (at === undefined) return undefined;
  return { x: node.box.x + at.x, y: node.box.y + at.y };
}

/**
 * An inner edge of the frame `frame`. It goes from a plug of the frame to a node in that frame, at any depth.
 *
 * A sibling edge is an inner edge too: it joins two children of the frame, and no end is a plug of a frame (FRAME-SIBLINGS).
 * An edge at two depths joins two nodes with different parents. `frame` is their nearest common frame, and no end is a plug of a frame (INTERIOR-ROUTE slice 2).
 * `plug` tells which end of the edge is the plug of the frame. A sibling edge and an edge at two depths have no `plug`.
 */
export interface InnerEdge {
  /** The edge. */
  readonly edge: Edge;
  /** The id of the frame node. */
  readonly frame: string;
  /** The end of the edge that is a plug of the frame. */
  readonly plug?: "source" | "target";
}

/** This function throws a `RangeError` when the parent of a node names no node, or when the parents of a node make a cycle. */
export function checkParents(graph: Graph, byId: ReadonlyMap<string, Node> = nodeIndex(graph)): void {
  const done = new Set<string>();
  for (const n of graph.nodes) {
    const seen = new Set<string>();
    for (let m: Node | undefined = n; m?.parent !== undefined && !done.has(m.id); ) {
      seen.add(m.id);
      const p = byId.get(m.parent);
      if (!p) throw new RangeError(`The parent "${m.parent}" of the node "${m.id}" names no node of the graph.`);
      if (seen.has(p.id)) throw new RangeError(`The parents of the node "${n.id}" make a cycle through the node "${p.id}".`);
      m = p;
    }
    for (const id of seen) done.add(id);
  }
}

/**
 * This function gives the ids of the frames that hold the node `id`, at any depth, the nearest first. A node does not hold itself.
 * A parent that names no node ends the list, and so does a cycle of parents.
 */
export function framesOf(byId: ReadonlyMap<string, Node>, id: string): string[] {
  const out: string[] = [];
  for (let p = byId.get(id)?.parent; p !== undefined && p !== id && !out.includes(p); p = byId.get(p)?.parent) out.push(p);
  return out;
}

/** This function tells if the node `frame` holds the node `id`, at any depth. A node does not hold itself. */
function holds(byId: ReadonlyMap<string, Node>, frame: string, id: string): boolean {
  for (let p = byId.get(id)?.parent; p !== undefined; p = byId.get(p)?.parent) if (p === frame) return true;
  return false;
}

/** This function gives the nearest frame that holds the two nodes, or `undefined`. When one node holds the other, the function gives `undefined`. */
function commonFrame(byId: ReadonlyMap<string, Node>, a: string, b: string): string | undefined {
  if (holds(byId, a, b) || holds(byId, b, a)) return undefined;
  for (let p = byId.get(a)?.parent; p !== undefined; p = byId.get(p)?.parent) if (holds(byId, p, b)) return p;
  return undefined;
}

/**
 * This function checks the parents of a graph (`checkParents`), and takes its inner edges out.
 * An inner edge of the frame F has a plug of F (`End.port`) at one end. F holds the node at the other end.
 *
 * A sibling edge of the frame F is an inner edge too. Its two ends have the parent F, and no end is a plug of a frame. It has no `plug`.
 *
 * An edge at two depths is an inner edge of the nearest common frame of its two ends. It has no `plug` either. An edge with no common frame stays an outer edge.
 * An edge from a frame to a node in that frame, without a plug, stays an outer edge too.
 *
 * The graph that it gives keeps each node and the other edges. A graph without `parent` comes back as the same object, with no inner edge.
 */
export function splitFrames(graph: Graph): {
  /** The graph with its outer edges only. */
  readonly graph: Graph;
  /** The inner edges, each with its frame. */
  readonly inner: readonly InnerEdge[];
} {
  if (!graph.nodes.some((n) => n.parent !== undefined)) return { graph, inner: [] };
  const byId = nodeIndex(graph);
  checkParents(graph, byId);
  const inner: InnerEdge[] = [];
  const edges = graph.edges.filter((e) => {
    if (e.source.port !== undefined && holds(byId, e.source.node, e.target.node)) inner.push({ edge: e, frame: e.source.node, plug: "source" });
    else if (e.target.port !== undefined && holds(byId, e.target.node, e.source.node)) inner.push({ edge: e, frame: e.target.node, plug: "target" });
    else {
      const frame = commonFrame(byId, e.source.node, e.target.node);
      if (frame === undefined) return true;
      inner.push({ edge: e, frame });
    }
    return false;
  });
  return { graph: inner.length === 0 ? graph : { ...graph, edges }, inner };
}

/**
 * This function gives the graph of a router without frames. It has the plugs of `resolvePorts`, and no inner edges with a plug of a frame (`splitFrames`).
 * Each router except `corners` uses it at the start of `route`. So an inner edge with a plug of a frame gets no route from such a router.
 * The graph keeps each inner edge without a plug, so that such a router gives it an outer route (FRAME-SIBLINGS).
 */
export function outerGraph(graph: Graph): Graph {
  const resolved = resolvePorts(graph);
  const { graph: outer, inner } = splitFrames(resolved);
  if (!inner.some((i) => i.plug === undefined)) return outer;
  const plugged = new Set(inner.filter((i) => i.plug !== undefined).map((i) => i.edge));
  return plugged.size === 0 ? resolved : { ...resolved, edges: resolved.edges.filter((e) => !plugged.has(e)) };
}

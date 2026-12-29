import type { Box, Point } from "../geom.ts";
import { nodeIndex, type End, type Graph, type Node, type Result, type Route, type Side } from "../model.ts";
import { middleOfSide } from "../plugs.ts";

/** One end of an edge for the routers that read only the boxes: `straightRoutes`, `elbowRoutes` and `aroundRoutes`. */
export interface WayEnd {
  /** The box of the end. */
  readonly box: Box;
  /** The point of a fixed plug. A free end has no point: its plug is in the middle of a side. */
  readonly fixed?: Point | undefined;
  /** The side of the plug. Without it, the router picks the side. */
  readonly side?: Side | undefined;
}

/** This function reads one end of an edge: its box, the point of a plug with `at`, and the side of its plug. `resolvePorts` gives `at` to each plug with `along`. */
export function wayEnd({ box, ports }: Node, end: End): WayEnd {
  const port = ports?.find((p) => p.id === end.port);
  return { box, fixed: port?.at && { x: box.x + port.at.x, y: box.y + port.at.y }, side: port?.side };
}

/** This function gives the plug of an end on a side: its fixed point, or the point in the middle of the side. */
export function plugOn(end: WayEnd, side: Side): Point {
  return end.fixed ?? middleOfSide(end.box, side);
}

/** This function gives the route of each edge from the function `way`. An edge with an end that names no node gets no route. */
export function edgeWays(graph: Graph, way: (source: WayEnd, target: WayEnd, s: Node, t: Node) => Point[]): Result {
  const byId = nodeIndex(graph);
  const routes: Route[] = [];
  for (const e of graph.edges) {
    const s = byId.get(e.source.node);
    const t = byId.get(e.target.node);
    if (s && t) routes.push({ edge: e.id, points: way(wayEnd(s, e.source), wayEnd(t, e.target), s, t) });
  }
  return { routes };
}

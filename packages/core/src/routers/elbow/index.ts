import { withBoxMargins } from "../../box-margins.ts";
import { outerGraph, type Graph, type Node, type Port, type Result, type Router } from "../../model.ts";
import { middleOfSide } from "../../plugs.ts";
import { clampToRange } from "../../plugs/range.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import { markBoard } from "../../through.ts";
import { elbowRoutes } from "./routes.ts";

/** The size limit of this router: the work grows with the number of the edges, and the marks read the index of the boxes. */
const MAX_NODES = 100_000;

/**
 * This function gives the graph for a router that puts a free plug in the middle of a side.
 * It keeps the outer edges and the edges between two nodes of one frame (`outerGraph`). A free plug with a `side` and a `range` gets the point of its range that is nearest to the middle.
 */
export function middleGraph(input: Graph): Graph {
  const graph = outerGraph(input);
  const pin = (n: Node, p: Port): Port => {
    if (p.at !== undefined || p.side === undefined || p.range === undefined) return p;
    const q = clampToRange(n.box, p.side, p, middleOfSide(n.box, p.side));
    return { ...p, at: { x: q.x - n.box.x, y: q.y - n.box.y } };
  };
  return { ...graph, nodes: graph.nodes.map((n) => (n.ports?.some((p) => p.range !== undefined) ? { ...n, ports: n.ports.map((p) => pin(n, p)) } : n)) };
}

/**
 * The router `elbow`: horizontal and vertical segments with at most two bends, as the edges of an organization chart.
 * An edge turns at the middle of the gap between its two boxes. Thus the edges of one parent to a row of children share their turn.
 * It does not read the other boxes. A route that goes through a box has the field `through`.
 */
export const elbowRouter: Router = withBoxMargins({
  name: "elbow",
  maxNodes: MAX_NODES,
  route(input: Graph): Result {
    const graph = middleGraph(input);
    return { routes: markBoard(graph, [...elbowRoutes(graph).routes]) };
  },
});

/** The strategy of the router `elbow`. It is opt-in: no default uses it. */
export const elbowStrategy: Strategy<"router", object> = defineStrategy({
  step: "router",
  name: "elbow",
  describe: "Horizontal and vertical segments with at most two bends. Each edge turns at the middle of the gap between its boxes, and it does not read the other boxes.",
  defaults: {},
  schema: {},
  maxNodes: MAX_NODES,
  run: (graph: Graph): Result => elbowRouter.route(graph),
});

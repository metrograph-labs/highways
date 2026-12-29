import { center, type Box, type Point } from "../geom.ts";
import { outerGraph, type Graph, type Result, type Router } from "../model.ts";
import { markBoard } from "../through.ts";
import { edgeWays, type WayEnd } from "./edge-ways.ts";

/** This function gives the point where the ray from the center of the box to `toward` leaves the box. */
export function boxExit(box: Box, toward: Point): Point {
  const c = center(box);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const tx = dx === 0 ? Infinity : box.w / 2 / Math.abs(dx);
  const ty = dy === 0 ? Infinity : box.h / 2 / Math.abs(dy);
  const t = Math.min(tx, ty);
  return { x: c.x + dx * t, y: c.y + dy * t };
}

/** This function gives the straight line between two ends. A free end goes where the line between the two centers leaves its box. */
export function straightWay(source: WayEnd, target: WayEnd): Point[] {
  const plug = (end: WayEnd, other: WayEnd): Point => end.fixed ?? boxExit(end.box, other.fixed ?? center(other.box));
  return [plug(source, target), plug(target, source)];
}

/**
 * This function gives one straight line for each edge, as `straightRouter`, without the marks `through` and `near`.
 *
 * - The marks need the index of the boxes, and that is most of the bytes of the router. A caller with its own check of the boxes imports this function.
 * - The function reads the graph as it is. A graph with inner edges or with an `along` goes through `outerGraph` first, as in `straightRouter`.
 */
export function straightRoutes(graph: Graph): Result {
  return edgeWays(graph, straightWay);
}

/**
 * The control of the benchmark: each edge is one straight line between its plugs.
 * A free plug goes where the line between the two centers leaves the box.
 * A line that goes through a box has the field `through`, as the routes of the other routers do (UNMARKED-THROUGH).
 */
export const straightRouter: Router = {
  name: "straight",
  route(input: Graph): Result {
    const graph = outerGraph(input);
    return { routes: markBoard(graph, [...straightRoutes(graph).routes]) };
  },
};

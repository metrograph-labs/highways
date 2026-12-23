/**
 * The open sides of a box. A free plug moves to one of them when the side that faces the other end is closed.
 * On a board of boxes that touch, the facing side of a box at the edge can lie on a neighbour. The way around the board starts at an outer side.
 */
import { center, polylineLength, type Box, type Point } from "../geom.ts";
import { fixedPortPoint, type End, type Node, type Side } from "../model.ts";
import { placePlug, pointOnSide, SIDE_NORMAL, type Plug } from "../plugs.ts";
import type { WayFinder } from "../ways.ts";

const SIDES = Object.keys(SIDE_NORMAL) as Side[];

/** This function tells if the router can choose the side of the plug: the end has no fixed point, and its port names no side. */
function isFree(node: Node, end: End): boolean {
  if (fixedPortPoint(node, end)) return false;
  return end.port === undefined || node.ports?.find((p) => p.id === end.port)?.side === undefined;
}

/**
 * This function gives the target as a side sees it. A target behind the side goes to its mirror place in front of the side.
 * Thus the plug on an outer side leans to the target, as the plug on the facing side does.
 */
function inFront(box: Box, side: Side, toward: Point): Point {
  const c = center(box);
  const n = SIDE_NORMAL[side];
  const behind = (toward.x - c.x) * n.x + (toward.y - c.y) * n.y < 0;
  if (!behind) return toward;
  return n.x === 0 ? { x: toward.x, y: 2 * c.y - toward.y } : { x: 2 * c.x - toward.x, y: toward.y };
}

/** This function gives the plugs that an end can use: its plug, and one plug on each other side when the end is free. A plug with a closed first step is not in the list. */
function openPlugs(ways: WayFinder, node: Node, end: End, toward: Point, plug: Plug): Plug[] {
  const own = isFree(node, end)
    ? [plug, ...SIDES.filter((side) => SIDE_NORMAL[side].x !== plug.normal.x || SIDE_NORMAL[side].y !== plug.normal.y).map((side) => ({ point: pointOnSide(node.box, side, inFront(node.box, side, toward)), normal: SIDE_NORMAL[side] }))]
    : [plug];
  return own.filter((p) => ways.opens(p));
}

/**
 * This function gives the way between two nodes from their plugs, as `WayFinder.between` does.
 * When that way goes through a box, the function tries the open sides of the free ends. The shortest way that goes through no box wins.
 * With `smooth`, the curve between two outer sides can go far out of the board. So the way around with round corners also takes part, and the shorter one wins.
 * With no such way, the function gives the first way, and the field `through` of its route names the boxes.
 * With `outSteps: false`, the function does not try the sides.
 */
export function wayOfEnds(ways: WayFinder, s: Node, source: End, t: Node, target: End, ps: Plug = placePlug(s, source, center(t.box)), pt: Plug = placePlug(t, target, center(s.box))): Point[] {
  const ends = new Set<Node>([s, t]);
  const first = ways.between(ps, pt, ends);
  if (!ways.outSteps || s === t || ways.obstacles.clearPath(first, 0, ends)) return first;
  const from = openPlugs(ways, s, source, center(t.box), ps);
  if (from.length === 0) return first;
  const to = openPlugs(ways, t, target, center(s.box), pt);
  let best: Point[] | undefined;
  let length = Infinity;
  for (const a of from) {
    for (const b of to) {
      if (a === ps && b === pt) continue;
      const curve = ways.clearCurve(a, b, ends);
      for (const way of curve ? [curve, ways.around(a, b, ends)] : [ways.around(a, b, ends)]) {
        const l = polylineLength(way);
        // The test takes the two end boxes too, because a plug on an outer side can see the target through its own box.
        if (l >= length || !ways.obstacles.clearPath(way, 0)) continue;
        best = way;
        length = l;
      }
    }
  }
  return best ?? first;
}

/**
 * The turn of a plug whose route leaves the box and comes back (the option `turnHooks` of the router `corners`).
 *
 * A free plug faces the other end, and the router does not know yet where the way goes.
 * Two facing walls can stand closer than two margins. Then each plug steps past the other plug, and the way comes back.
 * When a box closes the front, the way goes back around its own box.
 * This module puts such a plug on the other sides of its box and keeps the best way. A plug that the graph fixes keeps its place.
 */
import { center, polylineLength, type Point } from "../geom.ts";
import { fixedPortPoint, type End, type Node, type Side } from "../model.ts";
import { pointOnSide, SIDE_NORMAL, type Plug } from "../plugs.ts";
import type { WayFinder } from "../ways.ts";

/** The sides of a box in the order of the search. A tie keeps the first side. */
const SIDES: readonly Side[] = ["north", "east", "south", "west"];

/** The least cosine of a turn back, times the lengths of the two legs. A smaller value is the float error of a right angle. */
const SQUARE = 1e-9;

/** This function tells if the way comes back after its first leg. The angle between the first leg and the next leg is then over a right angle. */
function comesBack(points: readonly Point[], step: 1 | -1): boolean {
  const from = step === 1 ? 0 : points.length - 1;
  const [a, b, c] = [points[from], points[from + step], points[from + 2 * step]];
  if (!a || !b || !c) return false;
  return (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < -SQUARE;
}

/** This function gives the number of ends where the route leaves its plug and comes back: 0, 1 or 2. */
export function hookEnds(points: readonly Point[]): number {
  return (comesBack(points, 1) ? 1 : 0) + (comesBack(points, -1) ? 1 : 0);
}

/** This function tells if the graph fixes the plug of an end. The end then has a point, or its port has a side or a range. */
function isFixed(node: Node, end: End): boolean {
  const port = end.port === undefined ? undefined : node.ports?.find((p) => p.id === end.port);
  return fixedPortPoint(node, end) !== undefined || port?.side !== undefined || port?.range !== undefined;
}

/**
 * This function gives the places on a side that a turned plug can have.
 * The first place is on the line between the two centers, and the second place is straight in front of the other center.
 * On a long bar, the line between the centers leaves the box near the middle of its long wall. The way then goes back along the bar.
 * The place straight in front of the other center has no such way back.
 */
function places(node: Node, side: Side, toward: Point): Point[] {
  const { box } = node;
  const onLine = pointOnSide(box, side, toward);
  const inFront = pointOnSide(box, side, SIDE_NORMAL[side].x === 0 ? { x: toward.x, y: onLine.y } : { x: onLine.x, y: toward.y });
  return inFront.x === onLine.x && inFront.y === onLine.y ? [onLine] : [onLine, inFront];
}

/** This function gives the plugs that an end can have: its own plug first, then the plugs on each other side of a free end. */
function choices(node: Node, end: End, own: Plug, toward: Point): Plug[] {
  if (isFixed(node, end)) return [own];
  const others = SIDES.filter((side) => SIDE_NORMAL[side].x !== own.normal.x || SIDE_NORMAL[side].y !== own.normal.y);
  return [own, ...others.flatMap((side) => places(node, side, toward).map((point): Plug => ({ point, normal: SIDE_NORMAL[side] })))];
}

/**
 * This function gives the route with the fewest hooks among the places of its free plugs, and the shortest route of those.
 * A route with no hook comes back as it is, so it keeps its bytes and costs no search. With no better place, a route keeps its bytes too.
 * A straight line of two points is no answer, because the way finder gives it when it finds no way.
 */
export function turnHooks(ways: WayFinder, s: Node, source: End, t: Node, target: End, ps: Plug, pt: Plug, route: Point[]): Point[] {
  let hooks = hookEnds(route);
  if (hooks === 0) return route;
  const ends = new Set<Node>([s, t]);
  let best = route;
  let length = polylineLength(route);
  for (const from of choices(s, source, ps, center(t.box)))
    for (const to of choices(t, target, pt, center(s.box))) {
      if (from === ps && to === pt) continue;
      const other = ways.between(from, to, ends);
      if (other.length < 3) continue;
      const n = hookEnds(other);
      const l = polylineLength(other);
      if (n < hooks || (n === hooks && best !== route && l < length)) [best, hooks, length] = [other, n, l];
    }
  return best;
}

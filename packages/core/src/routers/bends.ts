/**
 * The bends of some routes as one set of points. The bends of all routes at one point are one bend, so a shared way stays shared.
 * The routers `stress` and `skeleton` move these bends.
 */
import { inflate, segmentHitsBox, type Point } from "../geom.ts";
import { nodeGrid } from "../grid.ts";
import { nodeIndex, type Graph, type Node, type Route } from "../model.ts";

/** The depth in a box up to which a leg does not go through it, as in the rule `no-pass-through` of `checkProperties`. */
const TOLERANCE = 0.5;

/** A leg from a bend to its neighbor on a route. `own` has the nodes that are an end of each edge on the leg. */
export interface BendLeg {
  readonly to: number;
  own: Set<Node>;
}

/** A bend, or an end of a route. An end does not move. */
export interface Bend {
  x: number;
  y: number;
  readonly free: boolean;
  readonly legs: Map<number, BendLeg>;
}

/** The bends of some routes, and the indices of the bends of each route. */
export interface Bends {
  readonly bends: readonly Bend[];
  readonly routes: readonly (readonly number[])[];
}

/** This function gives the bends of the routes `start`, in the order of the routes. */
export function bendsOf(graph: Graph, start: readonly Route[]): Bends {
  const byId = nodeIndex(graph);
  const ends = new Map(graph.edges.map((e) => [e.id, new Set([byId.get(e.source.node), byId.get(e.target.node)].filter((n) => n !== undefined))] as const));
  const bends: Bend[] = [];
  const known = new Map<string, number>();
  const bendAt = (p: Point, free: boolean): number => {
    const key = `${free} ${p.x} ${p.y}`;
    let i = known.get(key);
    if (i === undefined) {
      known.set(key, (i = bends.length));
      bends.push({ x: p.x, y: p.y, free, legs: new Map() });
    }
    return i;
  };
  const leg = (from: number, to: number, own: ReadonlySet<Node>): void => {
    const old = bends[from]!.legs.get(to);
    if (old) old.own = new Set([...old.own].filter((n) => own.has(n)));
    else bends[from]!.legs.set(to, { to, own: new Set(own) });
  };
  const routes = start.map(({ edge, points }) => {
    const ids = points.map((p, i) => bendAt(p, i > 0 && i < points.length - 1));
    const own = ends.get(edge) ?? new Set<Node>();
    for (let i = 1; i < ids.length; i++) {
      leg(ids[i - 1]!, ids[i]!, own);
      leg(ids[i]!, ids[i - 1]!, own);
    }
    return ids;
  });
  return { bends, routes };
}

/** This function gives the indices of the bends that can move, in the order of their places. So the order of the edges does not change the order of the moves. */
export function freeBends(bends: readonly Bend[]): number[] {
  return bends.flatMap((v, i) => (v.free ? [i] : [])).sort((a, b) => bends[a]!.x - bends[b]!.x || bends[a]!.y - bends[b]!.y);
}

/** This function gives the routes `start` with the present places of their bends. */
export function routesOf({ bends, routes }: Bends, start: readonly Route[]): Route[] {
  return start.map((r, k) => ({ edge: r.edge, points: routes[k]!.map((i) => ({ x: bends[i]!.x, y: bends[i]!.y })) }));
}

/** This type is a test of a move of one end of a leg from `old` to `p`. The other end is `q`. It tells if the leg gets too near to a box. */
export type LegGuard = (old: Point, p: Point, q: Point, own: ReadonlySet<Node>) => boolean;

/** This function gives a test of a move. A leg is too near when a box is nearer than `clearance` to it, and it was not so near before the move. */
export function legGuard(graph: Graph, clearance: number): LegGuard {
  const boxes = nodeGrid(graph.nodes);
  return (old, p, q, own) =>
    boxes.someSegment(p, q, clearance, (n) => {
      if (own.has(n)) return false;
      const near = inflate(n.box, clearance);
      if (!segmentHitsBox(p, q, near)) return false;
      const core = inflate(n.box, -TOLERANCE);
      return !segmentHitsBox(old, q, near) || (segmentHitsBox(p, q, core) && !segmentHitsBox(old, q, core));
    });
}

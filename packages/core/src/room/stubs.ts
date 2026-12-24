import { dist, type Point } from "../geom.ts";
import { laneRoom } from "../lane-room.ts";
import { nodeIndex, type Graph, type Node, type Result } from "../model.ts";
import { segmentsOf } from "../segments.ts";
import { Obstacles } from "../visibility.ts";
import { endLength, jogLength, legsOf, meanSide, turnOf, type BendLeg } from "./bends.ts";

/** The options of `longStubs`. The lane options agree with the options of `highwayCurves` that draw the bundles. */
export interface LongStubOptions {
  /** The distance between two lanes of a bundle. The default is 4. */
  readonly spacing?: number;
  /** The largest width of a bundle, from its outer lane to its outer lane. The default is `Infinity`. */
  readonly maxWidth?: number;
  /** The smallest radius of each lane. A stub grows until its arcs have this radius. The default is 4. */
  readonly minRadius?: number;
  /** The largest length of a stub. The default is 24. */
  readonly maxStub?: number;
  /** The free space that a longer stub, and the leg after it, keep to each box. The default is 2.5, half of the margin of the routers. */
  readonly clearance?: number;
}

/** The step between two lengths that the search of `longStubs` tries. */
const STEP = 1;
/** A longer stub must raise the score of its routes by more than this value. */
const GAIN = 1e-6;
/** A stub can turn its next leg by a right angle. A larger turn needs more length than the longer stub gives. */
const RIGHT = Math.PI / 2 + 1e-9;

/** One end of a route: its legs from the plug, and the node of the plug. */
interface PlugEnd {
  readonly legs: BendLeg[];
  readonly node: Node;
}

const keyOf = (p: Point): string => `${p.x},${p.y}`;

/** This function gives the same leg in the other direction. The lane is then on the other side. */
const flip = (l: BendLeg): BendLeg => ({ ...l, a: l.b, b: l.a, u: { x: -l.u.x, y: -l.u.y }, off: -l.off });

/** This function gives the leg from `a` to `b` with the lanes of the leg `l`. */
function legFrom(l: BendLeg, a: Point, b: Point): BendLeg {
  const len = dist(a, b);
  return { ...l, a, b, len, u: len > 0 ? { x: (b.x - a.x) / len, y: (b.y - a.y) / len } : l.u };
}

/** This function gives the part of the needed length that half of a leg gives, from 0 to 1. */
const part = (leg: BendLeg, need: number): number => (need <= 1e-6 ? 1 : Math.min(1, leg.len / 2 / need));

/**
 * This function gives the score of one end of a route: how much of its needed length each arc gets. It reads the arcs near the plug and at the end of the second leg.
 * `highwayCurves` gives each arc at most the half of its leg. The score is the sum of the parts, so a larger score is better.
 */
function scoreOf(stub: BendLeg, next: BendLeg, third: BendLeg | undefined, minRadius: number): number {
  const near = part(stub, jogLength(minRadius, stub.off)) + part(stub, endLength(stub, next, stub, minRadius)) + part(next, endLength(stub, next, next, minRadius));
  if (!third) return near;
  return near + part(next, endLength(next, third, next, minRadius)) + part(third, endLength(next, third, third, minRadius));
}

/**
 * This function gives the routes of `result` with a longer stub at each plug where a bundle has no length for its arcs.
 * A stub is the first or the last leg of a route. A router makes it as long as its margin, so the room of the board (`makeRoom`) cannot make it longer.
 *
 * The function moves the outer end of the stub away from the box, along the stub. All the routes that share the plug and this point move with it, so a bundle stays a bundle.
 * It takes the shortest stub with the best arcs, up to `maxStub`. The stub and the leg after it stay `clearance` from each box, and the turn after the stub does not go past a right angle.
 * A stub with no better length stays as it is. So does a stub with an end point that another route uses as a bend.
 */
export function longStubs(result: Result, graph: Graph, options: LongStubOptions = {}): Result {
  const minRadius = Math.max(0, options.minRadius ?? 4);
  const maxStub = options.maxStub ?? 24;
  const clearance = Math.max(0, options.clearance ?? 2.5);
  const byId = nodeIndex(graph);
  const edges = new Map(graph.edges.map((e) => [e.id, e]));
  const segments = segmentsOf(result);
  const legs = legsOf(segments, Math.max(0, options.spacing ?? 4), options.maxWidth ?? Infinity);
  // The ends of the routes by their plug and the outer end of their stub. `inner` has each point that is a bend of a route in another place.
  const groups = new Map<string, PlugEnd[]>();
  const inner = new Map<string, Set<string>>();
  const place = (p: Point, plug: string): void => {
    const key = keyOf(p);
    const known = inner.get(key);
    if (known) known.add(plug);
    else inner.set(key, new Set([plug]));
  };
  segments.paths.forEach((path, i) => {
    const route = legs[i]!;
    const edge = edges.get(path.edge);
    const ends = edge ? [byId.get(edge.source.node), byId.get(edge.target.node)] : [];
    const n = route.length;
    for (let j = 0; j + 1 < n; j++) place(route[j]!.b, j === 0 ? keyOf(route[0]!.a) : j === n - 2 ? keyOf(route[n - 1]!.b) : "bend");
    if (n < 3 || !ends[0] || !ends[1]) return;
    const both: [Node, BendLeg[]][] = [
      [ends[0], route],
      [ends[1], [...route].reverse().map(flip)],
    ];
    for (const [node, list] of both) {
      const key = `${keyOf(list[0]!.a)}>${keyOf(list[0]!.b)}`;
      const group = groups.get(key);
      const end: PlugEnd = { legs: list, node };
      if (group) group.push(end);
      else groups.set(key, [end]);
    }
  });
  const obstacles = new Obstacles(graph.nodes, Math.max(20, meanSide(graph.nodes)));
  const moved = new Map<string, Point>();
  for (const group of groups.values()) {
    const [a, b] = [group[0]!.legs[0]!.a, group[0]!.legs[0]!.b];
    const u = group[0]!.legs[0]!.u;
    const from = group[0]!.legs[0]!.len;
    // Only a bundle needs the length. One lane alone gets its arcs from `arcCurve`.
    if (group.every((e) => e.legs[0]!.lanes < 2 && e.legs[1]!.lanes < 2)) continue;
    if (inner.get(keyOf(b))!.size > 1 || !inner.get(keyOf(b))!.has(keyOf(a))) continue;
    // The other end of the second leg can have moved before, so each leg reads its points again.
    const now = (p: Point): Point => moved.get(keyOf(p)) ?? p;
    const total = (tip: Point): number =>
      group.reduce((sum, { legs: l }) => {
        const c = now(l[1]!.b);
        return sum + scoreOf(legFrom(l[0]!, a, tip), legFrom(l[1]!, tip, c), l[2] && legFrom(l[2], c, now(l[2].b)), minRadius);
      }, 0);
    const free = (tip: Point): boolean =>
      group.every(({ legs: l, node }) => {
        const c = now(l[1]!.b);
        const next = legFrom(l[1]!, tip, c);
        if (next.len < STEP || Math.abs(turnOf(u, next.u)) > Math.max(RIGHT, Math.abs(turnOf(u, l[1]!.u)))) return false;
        return obstacles.clear(a, tip, clearance, new Set([node])) && obstacles.clear(tip, c, clearance);
      });
    let best = total(b);
    let at: Point | undefined;
    for (let len = from + STEP; len <= maxStub + 1e-9; len += STEP) {
      const tip = { x: a.x + u.x * len, y: a.y + u.y * len };
      if (!free(tip)) break;
      const score = total(tip);
      if (score > best + GAIN) [best, at] = [score, tip];
    }
    if (at) moved.set(keyOf(b), at);
  }
  if (moved.size === 0) return result;
  const move = (points: readonly Point[]): readonly Point[] => (points.some((p) => moved.has(keyOf(p))) ? points.map((p) => moved.get(keyOf(p)) ?? p) : points);
  // A shared way that moved gets its free room again, when the router gave it.
  const way = <T extends { readonly room?: unknown }>(shared: T, before: readonly Point[], after: readonly Point[]): T =>
    after === before || shared.room === undefined ? shared : { ...shared, room: laneRoom(after, obstacles) };
  return {
    ...result,
    routes: result.routes.map((r) => ({ ...r, points: move(r.points) })),
    ...(result.runs ? { runs: result.runs.map((r) => way({ ...r, points: move(r.points) }, r.points, move(r.points))) } : {}),
    ...(result.bundles ? { bundles: result.bundles.map((r) => way({ ...r, trunk: move(r.trunk) }, r.trunk, move(r.trunk))) } : {}),
  };
}

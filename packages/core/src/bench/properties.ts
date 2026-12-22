import { dist, inflate, pointBoxDistance, segmentHitsBox, type Box, type Point } from "../geom.ts";
import { Grid } from "../grid.ts";
import { fixedPortPoint, framesOf, nodeIndex, type Graph, type Level, type Node, type Result } from "../model.ts";
import { PairIds } from "./pair-ids.ts";

/** A broken hard rule. A correct router has none. */
export interface Violation {
  readonly rule:
    | "complete"
    | "ends-at-plugs"
    | "fixed-plugs"
    | "no-pass-through"
    | "counts-sum"
    | "link-ends"
    | "bundle-trunk"
    | "run-shared";
  readonly edge?: string;
  readonly detail: string;
}

/** The tolerance of the hard rules, in units of the plane. */
export const TOLERANCE = 0.5;

/**
 * This function checks the hard rules of a result. Each edge has one route, and each route starts and ends at its nodes.
 * Fixed plugs stay in place. No route goes through a node that is not one of its ends or a frame that holds an end. The counts of each level add up.
 * A route from a node in a frame must leave that frame, so such a frame does not count, as in the through check (THROUGH-CHECK).
 * Each link of a level starts on the box of its source and ends on the box of its target.
 *
 * Each route of a bundle starts with its trunk, and an edge is in one bundle at most.
 * Each run has two edges or more, and the route of each edge holds the points of the run in a row.
 * The function gives at most `limit` violations.
 */
export function checkProperties(graph: Graph, result: Result, limit = 100): Violation[] {
  const out: Violation[] = [];
  const add = (v: Violation): boolean => {
    out.push(v);
    return out.length >= limit;
  };
  const byId = nodeIndex(graph);
  const grid = new Grid<Node>(180);
  for (const n of graph.nodes) grid.add(n, n.box);
  const routes = new Map<string, (typeof result.routes)[number]>();
  for (const r of result.routes) routes.set(r.edge, r);
  for (const e of graph.edges) {
    const r = routes.get(e.id);
    const s = byId.get(e.source.node);
    const t = byId.get(e.target.node);
    if (!s || !t) continue;
    if (!r || r.points.length < 2) {
      if (add({ rule: "complete", edge: e.id, detail: "no route" })) return out;
      continue;
    }
    const a = r.points[0]!;
    const b = r.points[r.points.length - 1]!;
    if (pointBoxDistance(a, s.box) > TOLERANCE || pointBoxDistance(b, t.box) > TOLERANCE)
      if (add({ rule: "ends-at-plugs", edge: e.id, detail: "an end of the route is away from its node" })) return out;
    const fs = fixedPortPoint(s, e.source);
    const ft = fixedPortPoint(t, e.target);
    if ((fs && dist(fs, a) > TOLERANCE) || (ft && dist(ft, b) > TOLERANCE))
      if (add({ rule: "fixed-plugs", edge: e.id, detail: "the route does not start or end at its fixed plug" })) return out;
    const holders = new Set([...framesOf(byId, s.id), ...framesOf(byId, t.id)]);
    for (let i = 1; i < r.points.length; i++) {
      const p = r.points[i - 1]!;
      const q = r.points[i]!;
      let hit: Node | undefined;
      grid.querySegment(p, q, 0, (n) => {
        if (!hit && n !== s && n !== t && !holders.has(n.id) && segmentHitsBox(p, q, inflate(n.box, -TOLERANCE))) hit = n;
      });
      if (hit) {
        if (add({ rule: "no-pass-through", edge: e.id, detail: `segment ${i} goes through ${hit.id}` })) return out;
        break;
      }
    }
  }
  const bundled = new Set<string>();
  for (const b of result.bundles ?? []) {
    for (const id of b.edges) {
      const r = routes.get(id);
      const shares = r !== undefined && r.points.length >= b.trunk.length && b.trunk.every((p, i) => dist(p, r.points[i]!) <= TOLERANCE);
      if (bundled.has(id) || !shares)
        if (add({ rule: "bundle-trunk", edge: id, detail: `bundle ${b.id}: the route is in two bundles or does not start with the trunk` })) return out;
      bundled.add(id);
    }
  }
  const ids = new PairIds();
  const lines = new Map<string, Line>();
  const lineOf = (id: string): Line | undefined => {
    let line = lines.get(id);
    const r = line === undefined ? routes.get(id) : undefined;
    if (r !== undefined) lines.set(id, (line = lineOfPoints(r.points, ids)));
    return line;
  };
  for (const run of result.runs ?? []) {
    if (run.edges.length < 2)
      if (add({ rule: "run-shared", detail: `run ${run.id} has fewer than two edges` })) return out;
    // The run gets its line and its reverse one time, not one time for each edge (ROUTE-SCALE).
    const part = lineOfPoints(run.points, ids);
    const back = lineOfPoints([...run.points].reverse(), ids);
    for (const id of run.edges) {
      const r = lineOf(id);
      // Most routes hold the same points as the run. So the check first looks at the place of the first point of the run.
      if (!r || !(holdsAtFirst(r, part) || holdsAtFirst(r, back) || holds(r, part) || holds(r, back)))
        if (add({ rule: "run-shared", edge: id, detail: `run ${run.id}: the route does not hold the points of the run in a row` })) return out;
    }
  }
  out.push(...checkLevels(graph, result.levels ?? [], limit - out.length));
  return out;
}

/**
 * This function checks the hard rules of the zoom levels. The counts of each level add up (`counts-sum`).
 * Each link of a level starts on the box of its source and ends on the box of its target (`link-ends`).
 * The function gives at most `limit` violations.
 */
export function checkLevels(graph: Graph, levels: readonly Level[], limit = 100): Violation[] {
  const out: Violation[] = [];
  const add = (v: Violation): boolean => {
    out.push(v);
    return out.length >= limit;
  };
  if (limit <= 0) return out;
  for (const level of levels) {
    const itemOf = new Map<string, string>();
    for (const it of level.items) for (const n of it.nodes) itemOf.set(n, it.id);
    if (itemOf.size !== graph.nodes.length)
      if (add({ rule: "counts-sum", detail: `level ${level.depth}: the items hold ${itemOf.size} of ${graph.nodes.length} nodes` }))
        return out;
    let between = 0;
    for (const e of graph.edges) if (itemOf.get(e.source.node) !== itemOf.get(e.target.node)) between++;
    const sum = level.links.reduce((s, l) => s + l.count, 0);
    if (sum !== between)
      if (add({ rule: "counts-sum", detail: `level ${level.depth}: the links count ${sum} edges, not ${between}` })) return out;
    const boxOf = new Map(level.items.map((it) => [it.id, it.box]));
    for (const l of level.links) {
      const s = boxOf.get(l.source);
      const t = boxOf.get(l.target);
      const p = l.points;
      if (!s || !t || p.length < 2 || !onBoundary(p[0]!, s) || !onBoundary(p[p.length - 1]!, t))
        if (add({ rule: "link-ends", detail: `level ${level.depth}: the link ${l.source} to ${l.target} does not start and end on the boundaries of its items` }))
          return out;
    }
  }
  return out;
}

/** This function tells if the point is on the boundary of the box, within `TOLERANCE`. */
function onBoundary(p: Point, b: Box): boolean {
  const inner = inflate(b, -TOLERANCE);
  const deep = p.x > inner.x && p.x < inner.x + inner.w && p.y > inner.y && p.y < inner.y + inner.h;
  return !deep && pointBoxDistance(p, b) <= TOLERANCE;
}

/** The points of a polyline in a form that is fast to compare. */
interface Line {
  /** The coordinates: x and y in turn. */
  readonly xy: Float64Array;
  /** The number of the first point. */
  readonly first: number;
  /** The index of the first place of each point, by its number. */
  readonly at: ReadonlyMap<number, number>;
}

/** This function gives the line of the points. */
function lineOfPoints(points: readonly Point[], ids: PairIds): Line {
  const xy = new Float64Array(2 * points.length);
  const at = new Map<number, number>();
  let first = -1;
  points.forEach((p, i) => {
    xy[2 * i] = p.x;
    xy[2 * i + 1] = p.y;
    const id = ids.id(p.x, p.y);
    if (i === 0) first = id;
    if (!at.has(id)) at.set(id, i);
  });
  return { xy, first, at };
}

/** This function tells if the line `p` holds the points of `part` in a row from the index `i` on. Two points are the same when their distance is `TOLERANCE` or less. */
function holdsAt(p: Line, part: Line, i: number): boolean {
  const n = part.xy.length;
  if (2 * i + n > p.xy.length) return false;
  for (let j = 0; j < n; j += 2) {
    const dx = Math.abs(part.xy[j]! - p.xy[2 * i + j]!);
    const dy = Math.abs(part.xy[j + 1]! - p.xy[2 * i + j + 1]!);
    if (!(dx <= TOLERANCE && dy <= TOLERANCE && Math.sqrt(dx * dx + dy * dy) <= TOLERANCE)) return false;
  }
  return true;
}

/** This function tells if the line `p` holds `part` from the first place in `p` with the first point of `part`. */
function holdsAtFirst(p: Line, part: Line): boolean {
  const i = p.at.get(part.first);
  return i !== undefined && holdsAt(p, part, i);
}

/** This function tells if the line `p` holds the points of `part` in a row. */
function holds(p: Line, part: Line): boolean {
  for (let i = 0; 2 * i + part.xy.length <= p.xy.length; i++) if (holdsAt(p, part, i)) return true;
  return false;
}

/** The open bundles of a board, and the parts of a drawn lane that go along them. The measures of the lanes share this code. */
import { distinctPoints } from "../curves/index.ts";
import { polylineLength, type Point } from "../geom.ts";
import { laneOffset, runKey, type SegmentGraph } from "../segments.ts";

/** A lane goes along a segment for the spacing where the cosine of the angle between their directions is at least this value. */
export const ALONG: number = Math.cos(Math.PI / 6);

/** This function gives points along a polyline, `step` apart, with the first point and the last point. */
export function resample(p: readonly Point[], step: number): Point[] {
  const out: Point[] = p.length > 0 ? [p[0]!] : [];
  let next = step;
  let s = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1]!;
    const b = p[i]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    while (next < s + l) {
      const t = (next - s) / l;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      next += step;
    }
    s += l;
  }
  if (p.length > 1) out.push(p[p.length - 1]!);
  return out;
}

/** The nearest point of a polyline to a point. */
export interface Nearest {
  /** The distance to the polyline. */
  readonly d: number;
  /** The place of the nearest point along the polyline. */
  readonly s: number;
  /** The unit direction of the piece of the polyline with the nearest point. */
  readonly u: Point;
}

/** This function gives the nearest point of a polyline to `q`. */
export function nearest(q: Point, p: readonly Point[]): Nearest {
  let best = Infinity;
  let at = 0;
  let u: Point = { x: 1, y: 0 };
  let s = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1]!;
    const b = p[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy);
    const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (l * l)));
    const d = Math.hypot(q.x - (a.x + t * dx), q.y - (a.y + t * dy));
    if (d < best && l > 0) {
      best = d;
      at = s + t * l;
      u = { x: dx / l, y: dy / l };
    }
    s += l;
  }
  return { d: best, s: at, u };
}

/** One open segment with two lanes or more, as the measure sees it. */
export interface Bundle {
  /** The center line, with no repeated points. */
  readonly c: readonly Point[];
  readonly edges: readonly string[];
  /** The direction of each lane along the center line: 1 forward, -1 back. */
  readonly sign: readonly number[];
  readonly spacing: number;
  /** The distance between each lane and the next lane, after the room of the segment. */
  readonly gaps: readonly number[];
  /** The largest distance from the center line of a point of a lane in the segment. */
  readonly band: number;
  readonly total: number;
}

/** This function gives the open segments with two lanes or more, in the order of the segments. */
export function bundlesOf(graph: SegmentGraph, open: ReadonlySet<string>, laneWidth: number, maxWidth: number): Bundle[] {
  const signs = new Map<string, number>();
  for (const path of graph.paths) for (const ref of path.segments) signs.set(`${ref.segment}|${path.edge}`, ref.reverse ? -1 : 1);
  const bundles: Bundle[] = [];
  for (const s of graph.segments) {
    const c = distinctPoints(s.points);
    if (s.count < 2 || !open.has(runKey(s.edges)) || c.length < 2) continue;
    const spacing = Math.min(laneWidth, maxWidth / (s.count - 1));
    const sign = s.edges.map((e) => signs.get(`${s.id}|${e}`) ?? 1);
    const gaps = s.edges.slice(1).map((_, k) => laneOffset(s, k, spacing).offset - laneOffset(s, k + 1, spacing).offset);
    bundles.push({ c, edges: s.edges, sign, spacing, gaps, band: ((s.count - 1) / 2) * spacing + spacing, total: polylineLength(c) });
  }
  return bundles;
}

/**
 * This function gives the parts of a sampled lane that go along a bundle. Each part is near its center line, between the places `from` and `to`.
 * Each part goes in the direction of the lane in the bundle. A lane that passes near the bundle in another direction is not in it there.
 */
export function partsAlong(p: readonly Point[], b: Bundle, sign: number, from: number, to: number, cos: number): Point[][] {
  const xs = b.c.map((q) => q.x);
  const ys = b.c.map((q) => q.y);
  const x0 = Math.min(...xs) - b.band;
  const x1 = Math.max(...xs) + b.band;
  const y0 = Math.min(...ys) - b.band;
  const y1 = Math.max(...ys) + b.band;
  const parts: Point[][] = [];
  let cur: Point[] = [];
  for (let i = 0; i < p.length; i++) {
    const q = p[i]!;
    let ok = q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
    if (ok) {
      const m = nearest(q, b.c);
      const a = p[Math.max(0, i - 1)]!;
      const z = p[Math.min(p.length - 1, i + 1)]!;
      const l = Math.hypot(z.x - a.x, z.y - a.y);
      ok = m.d <= b.band && m.s >= from && m.s <= to && l > 0 && sign * ((z.x - a.x) * m.u.x + (z.y - a.y) * m.u.y) >= cos * l;
    }
    if (ok) cur.push(q);
    else if (cur.length > 0) {
      parts.push(cur);
      cur = [];
    }
  }
  if (cur.length > 0) parts.push(cur);
  return parts;
}

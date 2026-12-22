/**
 * The curve `pegs` (EDA-024): a route is a rubber band around round pegs. Straight tangents and circle arcs go around the box corners that the route passes.
 * It is the shape of a wire in a router with no grid of angles. The radius of each arc is the clearance.
 */
import { dist, type Box, type Point } from "../../geom.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { arcCurve } from "../arc/index.ts";
import { distinctPoints, type CurveSegment } from "../model.ts";
import { sampleCurve } from "../sample.ts";
import type { CurveSpace } from "../space.ts";

/** The options of the curve strategy `pegs`. */
export interface PegsStrategyOptions {
  /** The radius of each peg: the distance from the band to a box corner. The default is 5. */
  readonly clearance?: number;
  /** The largest distance from a corner of the route to its peg. The peg is the corner of a box on the inner side of the turn. The default is 16. */
  readonly reach?: number;
}

/** The options of `pegsCurve`: the options of the strategy and the context of the route. */
export interface PegsOptions extends PegsStrategyOptions {
  /** The outward normal of the plug at the first point. With it, the first leg stays. */
  readonly startNormal?: Point;
  /** The outward normal of the plug at the last point. With it, the last leg stays. */
  readonly endNormal?: Point;
  /** The boxes of the pegs, which the curve must not go through. */
  readonly space?: CurveSpace;
}

/** The defaults of `pegsCurve`. */
export const PEGS_DEFAULTS: Readonly<Required<PegsStrategyOptions>> = Object.freeze({ clearance: 5, reach: 16 });

/** The declarations of the options of the curve strategy `pegs` (EDA-024). */
export const PEGS_SCHEMA: OptionSchema<Required<PegsStrategyOptions>> = {
  clearance: { type: "number", min: 1, max: 24, step: 1, marks: [2, 5, 10], default: 5, describe: "The radius of each peg: the distance from the band to a box corner." },
  reach: { type: "number", min: 4, max: 48, step: 2, marks: [8, 16, 32], default: 16, describe: "A box corner is a peg when it is at most this far from a corner of the route." },
};

/** One peg of the band: its center, its radius, and the side of the turn (1, -1, or 0 for a fixed point). */
export interface Peg {
  readonly at: Point;
  readonly radius: number;
  readonly side: -1 | 0 | 1;
}

/** One straight tangent: a point on it and its unit direction. */
interface Tangent {
  readonly from: Point;
  readonly to: Point;
  readonly d: Point;
}

const cross = (a: Point, b: Point): number => a.x * b.y - a.y * b.x;

/** This function gives the tangent from one peg to the next one, or `undefined` when the two pegs overlap too much. */
function tangent(a: Peg, b: Peg): Tangent | undefined {
  const dx = b.at.x - a.at.x;
  const dy = b.at.y - a.at.y;
  const l = dist(a.at, b.at);
  const ra = a.side * a.radius;
  const rb = b.side * b.radius;
  if (l < 1e-9 || Math.abs(rb - ra) >= l) return undefined;
  // The normal n has n·(b - a) = rb - ra, so each center is at its radius on the side of its turn.
  const across = (rb - ra) / l;
  const along = Math.sqrt(1 - across * across);
  const e = { x: dx / l, y: dy / l };
  const n = { x: across * e.x - along * e.y, y: across * e.y + along * e.x };
  return { from: { x: a.at.x - ra * n.x, y: a.at.y - ra * n.y }, to: { x: b.at.x - rb * n.x, y: b.at.y - rb * n.y }, d: { x: n.y, y: -n.x } };
}

/**
 * This function gives the corners of the band around the pegs: the crossings of its tangents. A circle of the radius of the peg in such a corner is the peg.
 * A peg that the tight band does not touch goes out first. The result is `undefined` when two pegs have no tangent.
 */
export function bandAround(pegs: readonly Peg[]): Point[] | undefined {
  const list = [...pegs];
  for (;;) {
    const lines: Tangent[] = [];
    for (let i = 1; i < list.length; i++) {
      const t = tangent(list[i - 1]!, list[i]!);
      if (!t) return undefined;
      lines.push(t);
    }
    const free = list.findIndex((q, i) => q.side !== 0 && cross(lines[i - 1]!.d, lines[i]!.d) * q.side <= 1e-9);
    if (free >= 0) {
      list.splice(free, 1);
      continue;
    }
    const out: Point[] = [list[0]!.at];
    for (let i = 1; i + 1 < list.length; i++) {
      const q = list[i]!;
      const a = lines[i - 1]!;
      const b = lines[i]!;
      const turn = cross(a.d, b.d);
      if (q.side === 0) out.push(q.at);
      else {
        const s = cross({ x: b.from.x - a.to.x, y: b.from.y - a.to.y }, b.d) / turn;
        out.push({ x: a.to.x + a.d.x * s, y: a.to.y + a.d.y * s });
      }
    }
    out.push(list[list.length - 1]!.at);
    return out;
  }
}

/** This function gives the box corner that a corner of the route goes around. It is the nearest one on the inner side of the turn, at most `reach` away. */
function pegAt(a: Point, v: Point, b: Point, side: -1 | 1, boxes: readonly Box[], reach: number): Point | undefined {
  const u = { x: v.x - a.x, y: v.y - a.y };
  const w = { x: b.x - v.x, y: b.y - v.y };
  let best: Point | undefined;
  let least = reach;
  for (const box of boxes) {
    if (box.x > v.x + reach || box.x + box.w < v.x - reach || box.y > v.y + reach || box.y + box.h < v.y - reach) continue;
    for (const c of [{ x: box.x, y: box.y }, { x: box.x + box.w, y: box.y }, { x: box.x, y: box.y + box.h }, { x: box.x + box.w, y: box.y + box.h }]) {
      const from = { x: c.x - v.x, y: c.y - v.y };
      const d = dist(c, v);
      if (d < least && cross(u, from) * side > 0 && cross(w, from) * side > 0) {
        least = d;
        best = c;
      }
    }
  }
  return best;
}

/**
 * This function draws the curve `pegs`. Each corner of the route finds its box corner, and the band goes tight around these pegs (`bandAround`).
 * A corner with no peg stays where it is. The arcs come from `arcCurve` with the clearance as the radius.
 * With `space`, a band through a box that the route avoids is not used. Then the result is the curve `arc` of the route, with the same radius.
 */
export function pegsCurve(points: readonly Point[], options: PegsOptions = {}): CurveSegment[] {
  const { clearance, reach } = { ...PEGS_DEFAULTS, ...options };
  const p = distinctPoints(points);
  const arcs = (q: readonly Point[]): CurveSegment[] => arcCurve(q, { radius: clearance, ...(options.space ? { space: options.space } : {}) });
  if (p.length < 3) return arcs(p);
  const boxes = options.space?.boxes ?? [];
  const last = p.length - 1;
  const pegs = p.map((v, i): Peg => {
    const fixed: Peg = { at: v, radius: 0, side: 0 };
    if (i === 0 || i === last || (i === 1 && options.startNormal) || (i === last - 1 && options.endNormal)) return fixed;
    const a = p[i - 1]!;
    const b = p[i + 1]!;
    const turn = cross({ x: v.x - a.x, y: v.y - a.y }, { x: b.x - v.x, y: b.y - v.y });
    if (Math.abs(turn) < 1e-9) return fixed;
    const side = turn > 0 ? 1 : -1;
    const at = pegAt(a, v, b, side, boxes, reach);
    return at ? { at, radius: clearance, side } : fixed;
  });
  const band = pegs.some((q) => q.side !== 0) ? bandAround(pegs) : undefined;
  if (!band) return arcs(p);
  const curve = arcs(band);
  return options.space?.addsHit(sampleCurve(curve, options.space.tolerance), p) ? arcs(p) : curve;
}

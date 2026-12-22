/**
 * The band of a route: the samples of its polyline between two leads. The curves `elastic` and `rod` move the band, and a spline goes through it.
 */
import { dist, polylineLength, type Box, type Point } from "../geom.ts";
import { distinctPoints, type CurveSegment } from "./model.ts";
import { sampleCurve } from "./sample.ts";
import type { CurveSpace } from "./space.ts";
import { splineCurve } from "./spline/index.ts";

/** The options of `bandCurve`. */
export interface BandOptions {
  /** The distance between two samples of the band. */
  readonly step: number;
  /** The length of the lead at each end, where the band stays on the polyline. */
  readonly lead: number;
  /** The distance from the band at which a box counts as near. */
  readonly clearance: number;
  /** The outward normal of the plug at the first point. */
  readonly startNormal?: Point | undefined;
  /** The outward normal of the plug at the last point. */
  readonly endNormal?: Point | undefined;
  /** The boxes that the curve must not go through. */
  readonly space?: CurveSpace | undefined;
}

/** The weights of the band that the function tries when the full band goes through a box. The last weight 0 gives the polyline. */
const BLENDS = [1, 0.5, 0.25, 0.125, 0];

/** This function gives the point at the distance `s` along the polyline `p`, with the lengths `len` of its legs. */
function pointAt(p: readonly Point[], len: readonly number[], s: number): Point {
  let rest = Math.max(0, s);
  for (let i = 0; i < len.length; i++) {
    const l = len[i]!;
    if (rest <= l || i === len.length - 1) {
      const t = l === 0 ? 0 : Math.min(1, rest / l);
      return { x: p[i]!.x + (p[i + 1]!.x - p[i]!.x) * t, y: p[i]!.y + (p[i + 1]!.y - p[i]!.y) * t };
    }
    rest -= l;
  }
  return p[p.length - 1]!;
}

/**
 * This function gives the samples of a polyline from the distance `from` to the distance `to`, at most `step` apart.
 * The samples include the corners of the polyline.
 * The corners stay samples, so the band starts on the polyline itself.
 */
function samples(p: readonly Point[], len: readonly number[], from: number, to: number, step: number): Point[] {
  const at = new Set<number>([from, to]);
  let s = 0;
  for (const l of len) {
    s += l;
    if (s > from && s < to) at.add(s);
  }
  const marks = [...at].sort((a, b) => a - b);
  const out: number[] = [];
  for (let i = 0; i + 1 < marks.length; i++) {
    const a = marks[i]!;
    const b = marks[i + 1]!;
    const k = Math.max(1, Math.ceil((b - a) / step));
    for (let j = 0; j < k; j++) out.push(a + ((b - a) * j) / k);
  }
  out.push(to);
  return out.map((v) => pointAt(p, len, v));
}

/** This function gives the push of the boxes on the point `q`: for each box nearer than `clearance`, `clearance - d` away from its nearest point. */
export function pushOf(q: Point, boxes: readonly Box[], clearance: number): Point {
  let fx = 0;
  let fy = 0;
  for (const b of boxes) {
    const nx = Math.max(b.x, Math.min(b.x + b.w, q.x));
    const ny = Math.max(b.y, Math.min(b.y + b.h, q.y));
    const dx = q.x - nx;
    const dy = q.y - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 === 0 || d2 >= clearance * clearance) continue;
    const d = Math.sqrt(d2);
    fx += (dx / d) * (clearance - d);
    fy += (dy / d) * (clearance - d);
  }
  return { x: fx, y: fy };
}

/**
 * This function draws the curve of a band. The function `relax` gives the band after its moves, from the band on the polyline and the near boxes.
 * It keeps the first and the last sample. Then a centripetal spline goes through the band.
 * If the spline goes through a box that the polyline avoids, the band moves back toward the polyline.
 * When the route has no band, or no weight of the band is clear, the result is the fallback.
 * With a plug normal, the fallback is the spline of the polyline with the same normals and space. Thus the curve leaves along the normal (C10).
 * Without a plug normal, the fallback is the polyline as it is.
 */
export function bandCurve(points: readonly Point[], options: BandOptions, relax: (band: readonly Point[], boxes: readonly Box[]) => readonly Point[]): CurveSegment[] {
  const p = distinctPoints(points);
  const { step, clearance } = options;
  const context = {
    ...(options.startNormal ? { startNormal: options.startNormal } : {}),
    ...(options.endNormal ? { endNormal: options.endNormal } : {}),
  };
  const straight = (): CurveSegment[] => {
    if (p.length < 2 || (!options.startNormal && !options.endNormal)) return p.map((to, i): CurveSegment => (i === 0 ? { kind: "move", to } : { kind: "line", to }));
    return splineCurve(p, { ...context, ...(options.space ? { space: options.space } : {}) });
  };
  if (p.length < 3) return straight();
  const len = p.slice(1).map((q, i) => dist(p[i]!, q));
  const total = polylineLength(p);
  const lead = Math.min(options.lead, len[0]!, len[len.length - 1]!, total / 4);
  if (total - 2 * lead <= step) return straight();
  const band = samples(p, len, lead, total - lead, step);
  const lo = { x: Math.min(...band.map((q) => q.x)) - clearance, y: Math.min(...band.map((q) => q.y)) - clearance };
  const hi = { x: Math.max(...band.map((q) => q.x)) + clearance, y: Math.max(...band.map((q) => q.y)) + clearance };
  const boxes = (options.space?.boxes ?? []).filter((b) => b.x <= hi.x && b.x + b.w >= lo.x && b.y <= hi.y && b.y + b.h >= lo.y);
  const relaxed = relax(band, boxes);
  for (const w of BLENDS) {
    if (w === 0) break;
    const mid = band.map((q, i) => ({ x: q.x + (relaxed[i]!.x - q.x) * w, y: q.y + (relaxed[i]!.y - q.y) * w }));
    const curve = splineCurve([p[0]!, ...mid, p[p.length - 1]!], context);
    if (!options.space || !options.space.addsHit(sampleCurve(curve, options.space.tolerance), p)) return curve;
  }
  return straight();
}

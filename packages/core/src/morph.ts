/**
 * This module blends the link of a far level into the routes of its edges while a camera zooms (WILD-015). Terrain engines blend two levels of detail in the same way.
 * The two ends of the blend are the exact lines of the two levels, so no frame jumps at the start or at the stop.
 */
import { segmentHitsBox, type Box, type Point } from "./geom.ts";

/** This function gives the share of the blend at a scale. It is 0 at the scale `from` or less, 1 at the scale `to` or more, and a smooth step between them. */
export function morphShare(scale: number, from: number, to: number): number {
  if (!(to > from)) return scale >= to ? 1 : 0;
  const t = Math.min(1, Math.max(0, (scale - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** This function gives the share of the length of a line at each of its points, from 0 to 1. */
function sharesOf(p: readonly Point[]): number[] {
  const sum = [0];
  for (let i = 1; i < p.length; i++) {
    const dx = p[i]!.x - p[i - 1]!.x;
    const dy = p[i]!.y - p[i - 1]!.y;
    sum.push(sum[i - 1]! + Math.sqrt(dx * dx + dy * dy));
  }
  const total = sum[sum.length - 1]!;
  return sum.map((s, i) => (i === p.length - 1 ? 1 : total > 0 ? s / total : 0));
}

/** This function gives the points of a line at sorted shares of its length. */
function pointsAt(p: readonly Point[], shares: readonly number[], at: readonly number[]): Point[] {
  let j = 1;
  return at.map((s) => {
    while (j < p.length - 1 && shares[j]! < s) j++;
    const [a, b] = [p[j - 1]!, p[j]!];
    const span = shares[j]! - shares[j - 1]!;
    const t = span > 0 ? Math.min(1, Math.max(0, (s - shares[j - 1]!) / span)) : 1;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  });
}

/** The options of `morphLine`. */
export interface MorphOptions {
  /**
   * The boxes that the blend goes around. Each box that the coarse line or the fine line goes through does not count.
   * Without the option, a blend can go through a box that the two lines pass on different sides.
   */
  readonly clear?: readonly Box[];
  /** The distance of the blend from a box of `clear`. The default is 2. */
  readonly margin?: number;
}

/**
 * This function gives the blend of two lines at a share `t` from 0 (the coarse line) to 1 (the fine line).
 * The point of the blend at a share `s` of the length is `(1 - t) · coarse(s) + t · fine(s)`. The blend has a point at each corner of the two lines, so its two ends are the exact lines.
 * With the option `clear`, each part of the blend in a box moves to the boundary of the box, away from its center.
 */
export function morphLine(coarse: readonly Point[], fine: readonly Point[], t: number, options: MorphOptions = {}): Point[] {
  if (!(t > 0) || fine.length < 2) return coarse.map((q) => ({ x: q.x, y: q.y }));
  if (t >= 1 || coarse.length < 2) return fine.map((q) => ({ x: q.x, y: q.y }));
  const [a, b] = [sharesOf(coarse), sharesOf(fine)];
  const at = [...new Set([...a, ...b])].sort((x, y) => x - y);
  const [p, q] = [pointsAt(coarse, a, at), pointsAt(fine, b, at)];
  const line = p.map((c, i) => ({ x: c.x + (q[i]!.x - c.x) * t, y: c.y + (q[i]!.y - c.y) * t }));
  const { clear = [], margin = 2 } = options;
  const own = (box: Box): boolean => goesThrough(coarse, box) || goesThrough(fine, box);
  return clear.reduce<Point[]>((l, box) => (goesThrough(l, box) && !own(box) ? around(l, box, margin) : l), line);
}

/** This function tells if a line goes through a box. */
function goesThrough(p: readonly Point[], box: Box): boolean {
  for (let i = 1; i < p.length; i++) if (segmentHitsBox(p[i - 1]!, p[i]!, box)) return true;
  return false;
}

/** This function gives a line that follows the boundary of a box, `margin` from it, where the line `p` is in the box. The two ends of the line stay. */
function around(p: readonly Point[], box: Box, margin: number): Point[] {
  const [w, h] = [box.w / 2 + margin, box.h / 2 + margin];
  const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const corners = [{ x: -w, y: -h }, { x: w, y: -h }, { x: w, y: h }, { x: -w, y: h }];
  /** The place of a point on the boundary, from 0 to 4 clockwise: 0 is the corner at the top left. */
  const place = (v: Point): number => (v.y <= -h ? (v.x + w) / (2 * w) : v.x >= w ? 1 + (v.y + h) / (2 * h) : v.y >= h ? 2 + (w - v.x) / (2 * w) : 3 + (h - v.y) / (2 * h));
  const out: Point[] = [p[0]!];
  let last: number | undefined;
  const add = (v: Point): void => {
    const scale = Math.max(Math.abs(v.x) / w, Math.abs(v.y) / h);
    if (scale >= 1) {
      last = undefined;
      out.push({ x: c.x + v.x, y: c.y + v.y });
      return;
    }
    // A point in the box goes out along its ray from the center. The exact center goes to the top.
    const s = scale > 0 ? 1 / scale : 0;
    const to = s === 0 ? { x: 0, y: -h } : Math.abs(v.x) / w >= Math.abs(v.y) / h ? { x: Math.sign(v.x) * w, y: v.y * s } : { x: v.x * s, y: Math.sign(v.y) * h };
    const next = place(to) % 4;
    if (last !== undefined) {
      const turn = ((next - last + 6) % 4) - 2;
      const step = Math.sign(turn);
      for (let k = step > 0 ? Math.floor(last) + 1 : Math.ceil(last) - 1; step !== 0 && (k - last) * step < Math.abs(turn); k += step) {
        const corner = corners[((k % 4) + 4) % 4]!;
        out.push({ x: c.x + corner.x, y: c.y + corner.y });
      }
    }
    last = next;
    out.push({ x: c.x + to.x, y: c.y + to.y });
  };
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1]!, p[i]!];
    const [u, v] = [{ x: a.x - c.x, y: a.y - c.y }, { x: b.x - c.x, y: b.y - c.y }];
    const length = Math.sqrt((v.x - u.x) ** 2 + (v.y - u.y) ** 2);
    const near = goesThrough([a, b], { x: c.x - w, y: c.y - h, w: 2 * w, h: 2 * h });
    const n = near ? Math.max(1, Math.ceil(length / Math.max(0.5, margin))) : 1;
    for (let k = 1; k <= n; k++) {
      if (i === p.length - 1 && k === n) break;
      add({ x: u.x + ((v.x - u.x) * k) / n, y: u.y + ((v.y - u.y) * k) / n });
    }
  }
  out.push(p[p.length - 1]!);
  return out;
}

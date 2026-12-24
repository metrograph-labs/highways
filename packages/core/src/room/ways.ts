/**
 * The ways of the links of a board, and the parts of a way that go along a gap. The room strategies share this code.
 */
import type { Point } from "../geom.ts";
import { levelLinks } from "../levels.ts";
import type { Edge, Router } from "../model.ts";
import type { Boxed, Gap, RoomLink } from "./index.ts";

/** An axis of the board. */
export type Axis = "x" | "y";

/** This function gives the axis at a right angle to an axis. */
export const other = (a: Axis): Axis => (a === "x" ? "y" : "x");

/** This function gives the points of the way of each link on the probe board, in the order of the links. */
export function probeWays(items: readonly Boxed[], links: readonly RoomLink[], gutter: number, router: Router | undefined): (readonly Point[])[] {
  if (router) {
    const edges: Edge[] = links.map((l, i) => ({ id: `l${i}`, source: { node: l.source }, target: { node: l.target } }));
    const routes = new Map(router.route({ nodes: items, edges }).routes.map((r) => [r.edge, r.points]));
    return edges.map((e) => routes.get(e.id) ?? []);
  }
  const level = items.map((i) => ({ id: i.id, box: i.box, nodes: [i.id] }));
  const pairs = links.map((l) => ({ source: l.source, target: l.target, count: l.count ?? 1 }));
  // The margin puts the corners of the two sides of a gap on its middle line.
  const out = levelLinks(level, pairs, { margin: Math.max(1, gutter / 2) });
  const byPair = new Map(out.map((l) => [`${l.source}\u0000${l.target}`, l.points]));
  return links.map((l) => byPair.get(`${l.source}\u0000${l.target}`) ?? []);
}

/**
 * This function gives the spans along the axis of a gap where the polyline goes along the channel from `lo` to `hi`.
 * The axis `x` gap is a vertical channel, so its spans are on the y axis.
 */
export function alongSpans(p: readonly Point[], axis: Axis, lo: number, hi: number): [number, number][] {
  const across = axis;
  const along = other(axis);
  const out: [number, number][] = [];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1]!;
    const b = p[i]!;
    const da = b[across] - a[across];
    // The part of the segment inside the channel, as the parameters t0 and t1 of the segment.
    let t0 = 0;
    let t1 = 1;
    if (Math.abs(da) < 1e-9) {
      if (a[across] < lo - 1e-6 || a[across] > hi + 1e-6) continue;
    } else {
      const u = (lo - a[across]) / da;
      const v = (hi - a[across]) / da;
      t0 = Math.max(0, Math.min(u, v));
      t1 = Math.min(1, Math.max(u, v));
      if (t1 <= t0) continue;
    }
    const s = a[along] + (b[along] - a[along]) * t0;
    const e = a[along] + (b[along] - a[along]) * t1;
    const run = Math.abs(e - s);
    const cross = Math.abs(da) * (t1 - t0);
    if (run > cross && run > 1e-6) out.push([Math.min(s, e), Math.max(s, e)]);
  }
  return out;
}

/** This function joins the spans that overlap, so that one link counts one time at each place. */
export function joinSpans(spans: [number, number][]): [number, number][] {
  spans.sort((u, v) => u[0] - v[0]);
  const out: [number, number][] = [];
  for (const s of spans) {
    const last = out[out.length - 1];
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else out.push([s[0], s[1]]);
  }
  return out;
}

/** This function gives the largest sum of the weights of the spans that overlap at one place. Spans that only touch do not overlap. */
export function density(spans: readonly { from: number; to: number; w: number }[]): number {
  const events: [number, number][] = [];
  for (const s of spans) events.push([s.from, s.w], [s.to, -s.w]);
  // At one coordinate, the ends come before the starts.
  events.sort((u, v) => u[0] - v[0] || u[1] - v[1]);
  let n = 0;
  let best = 0;
  for (const [, w] of events) {
    n += w;
    best = Math.max(best, n);
  }
  return best;
}

/** The parts of a gap that tell its place on the open board. */
type OpenedGap = Pick<Gap, "axis" | "at" | "width" | "need">;

/**
 * This function gives the place of the far side of a gap on the board that `openGaps` makes. The side moves with the growth of each gap up to this one.
 * The near side is `need` before it. A search for the gaps of the open board can find more gaps, because two edges nearer than `snap` can move apart.
 */
export function openedAt(gap: OpenedGap, gaps: readonly OpenedGap[], snap: number): number {
  let grow = 0;
  for (const h of gaps) if (h.axis === gap.axis && h.at <= gap.at + snap) grow += h.need - h.width;
  return gap.at + grow;
}

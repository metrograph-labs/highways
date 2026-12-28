import type { Point } from "../geom.ts";

/** The text of a label, its size on the screen and the places where it can stand. All lengths are in pixels, and the anchors are in units of the plane. */
export interface LabelInput {
  readonly id: string;
  /** The places that the label can name. The label stands at one of them. */
  readonly anchors: readonly Point[];
  /** The level of the kind of the label in its rung, from 0. A marker of a later level does not move the label. */
  readonly level: number;
  /** The distance from an anchor to the label. With 0, the label can also stand on the anchor. */
  readonly radius: number;
  readonly w: number;
  readonly h: number;
  /** The range of scales in which the rungs show the label. */
  readonly from: number;
  readonly to: number;
}

/** A marker that a label must not cover, in a range of scales. */
export interface LabelObstacle extends Point {
  readonly level: number;
  readonly radius: number;
  readonly from: number;
  readonly to: number;
}

/** A label with its place. It shows from the scale `from` to the scale `to`, and it does not move in that range. */
export interface PlacedZoomLabel {
  readonly id: string;
  /** The index of the anchor that the label names. */
  readonly anchor: number;
  readonly x: number;
  readonly y: number;
  /** The place of the top left corner of the label, in pixels from its anchor. */
  readonly ox: number;
  readonly oy: number;
  readonly w: number;
  readonly h: number;
  readonly from: number;
  readonly to: number;
}

/** The free distance between two labels, in pixels. */
export const LABEL_GAP = 2;

/** A box on the screen that follows a point of the plane. */
interface Follower {
  readonly x: number;
  readonly y: number;
  readonly ox: number;
  readonly oy: number;
  readonly w: number;
  readonly h: number;
}

/** The largest distance from the anchor of a box to a point of the box, on the x axis. */
const reachOf = (b: Follower): number => Math.max(-b.ox, b.ox + b.w);

/**
 * This function gives the largest scale at which two boxes touch, in the range from `from` to `to`. It gives -1 when they do not touch in the range.
 * A box keeps its size on the screen, and its anchor moves with the scale. So the scales at which two boxes touch are one interval.
 */
export function lastTouch(a: Follower, b: Follower, from: number, to: number): number {
  let low = from;
  let high = to;
  for (const [d, start, size, other] of [
    [b.x - a.x, b.ox - a.ox, b.w, a.w],
    [b.y - a.y, b.oy - a.oy, b.h, a.h],
  ] as const) {
    // The boxes touch on this axis when -(size + gap) < d × scale + start < other + gap.
    const [least, most] = [-size - LABEL_GAP - start, other + LABEL_GAP - start];
    if (d === 0) {
      if (least >= 0 || most <= 0) return -1;
      continue;
    }
    const [s, t] = d > 0 ? [least / d, most / d] : [most / d, least / d];
    low = Math.max(low, s);
    high = Math.min(high, t);
  }
  return low < high ? high : -1;
}

/** This function gives the places of a label around an anchor, the best one first: right, left, above, below, and the four corners. */
export function sidesOf({ radius: r, w, h }: Pick<LabelInput, "radius" | "w" | "h">): { readonly ox: number; readonly oy: number }[] {
  const middle = { ox: -w / 2, oy: -h / 2 };
  if (r === 0) return [middle];
  const [right, left, above, below] = [r, -r - w, -r - h, r];
  return [
    { ox: right, oy: middle.oy },
    { ox: left, oy: middle.oy },
    { ox: middle.ox, oy: above },
    { ox: middle.ox, oy: below },
    { ox: right * 0.7, oy: above * 0.9 },
    { ox: right * 0.7, oy: below * 0.7 },
    { ox: left + r * 0.3, oy: above * 0.9 },
    { ox: left + r * 0.3, oy: below * 0.7 },
  ];
}

const follower = (at: Point, side: { readonly ox: number; readonly oy: number }, label: Pick<LabelInput, "w" | "h">): Follower => ({ x: at.x, y: at.y, ox: side.ox, oy: side.oy, w: label.w, h: label.h });

/**
 * This function gives each label a place and one range of scales. The labels come in the order of their importance.
 *
 * In its range, a label touches no label before it and no marker, at each place of the camera. The range goes up to the end of the rungs of the label.
 * So a name that shows stays while the view zooms in, and the way back shows the same names. For each label, the function takes
 * the place where the range starts first. A label with no free place at its largest scale does not show.
 */
export function labelRanges(labels: readonly LabelInput[], obstacles: readonly LabelObstacle[] = []): PlacedZoomLabel[] {
  const placed: PlacedZoomLabel[] = [];
  const marks = obstacles.map((o) => ({ x: o.x, y: o.y, ox: -o.radius, oy: -o.radius, w: 2 * o.radius, h: 2 * o.radius, from: o.from, to: o.to, level: o.level }));
  for (const label of labels) {
    // A box that is too far away at the first scale of the label is farther away at each larger scale.
    const reach = label.radius + label.w + LABEL_GAP;
    const near = <T extends Follower & { readonly to: number }>(o: T): boolean => o.to > label.from && label.anchors.some((at) => Math.abs(o.x - at.x) * label.from < reach + reachOf(o));
    const names = placed.filter(near);
    const dots = label.radius > 0 ? marks.filter((m) => m.level <= label.level && near(m)) : [];
    let best: PlacedZoomLabel | undefined;
    label.anchors.forEach((at, anchor) => {
      for (const side of sidesOf(label)) {
        const box = follower(at, side, label);
        const limit = best?.from ?? label.to;
        let from = label.from;
        const over = (o: Follower & { readonly from: number; readonly to: number }): boolean => {
          const last = lastTouch(o, box, Math.max(from, o.from), Math.min(label.to, o.to));
          if (last > from) from = last;
          return from >= limit;
        };
        if (names.some(over)) continue;
        if (dots.some((m) => (m.x !== at.x || m.y !== at.y) && over(m))) continue;
        if (from < limit) best = { id: label.id, anchor, ...box, from, to: label.to };
      }
    });
    if (best !== undefined) placed.push(best);
  }
  return placed;
}

/**
 * This function places the labels for one scale alone, with the first free side of each label. It is the older rule.
 * A label can change its side or go away while the view zooms in, because no scale knows the labels of the next one.
 */
export function labelsAtScale(labels: readonly LabelInput[], scale: number): PlacedZoomLabel[] {
  const placed: PlacedZoomLabel[] = [];
  for (const label of labels) {
    if (scale < label.from || scale >= label.to) continue;
    const free = label.anchors.flatMap((at, anchor) => sidesOf(label).map((side) => ({ anchor, box: follower(at, side, label) })));
    const spot = free.find(({ box }) => placed.every((p) => lastTouch(p, box, scale * (1 - 1e-9), scale * (1 + 1e-9)) < 0));
    if (spot !== undefined) placed.push({ id: label.id, anchor: spot.anchor, ...spot.box, from: scale, to: scale });
  }
  return placed;
}

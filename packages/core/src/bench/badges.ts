import type { Box } from "../geom.ts";
import { lineCrossings, type Badge, type BadgeLine } from "../room/badges/index.ts";

/** The faults of the count badges of a drawing (the measure P1 of the catalog). A badge that covers two boxes counts one time. */
export interface BadgeFaults {
  readonly badges: number;
  /** The badges that cover a part of a box. */
  readonly onBox: number;
  /** The badges that cover a part of another badge. */
  readonly onBadge: number;
  /** The badges that cover a crossing of two lines. */
  readonly onCrossing: number;
}

const EPS = 1e-5;
const covers = (a: Box, b: Box): boolean => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > EPS && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > EPS;

/** This function counts the badges that cover a box, another badge or a crossing. A badge that only touches one of them is no fault. */
export function measureBadges(lines: readonly BadgeLine[], boxes: readonly Box[], badges: readonly Pick<Badge, "box">[]): BadgeFaults {
  const points = lineCrossings(lines);
  const count = (fault: (b: Box, i: number) => boolean): number => badges.filter((b, i) => fault(b.box, i)).length;
  return {
    badges: badges.length,
    onBox: count((b) => boxes.some((x) => covers(b, x))),
    onBadge: count((b, i) => badges.some((o, j) => j !== i && covers(b, o.box))),
    onCrossing: count((b) => points.some((p) => p.x > b.x + EPS && p.x < b.x + b.w - EPS && p.y > b.y + EPS && p.y < b.y + b.h - EPS)),
  };
}

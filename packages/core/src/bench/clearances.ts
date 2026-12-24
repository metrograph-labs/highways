import { segmentBoxDistance, type Box, type Point } from "../geom.ts";
import type { Grid } from "../grid.ts";
import type { Node } from "../model.ts";
import { predicateSink } from "../predicate-sink.ts";

/** The nodes at the ends of a route. */
export interface Ends {
  readonly source: Node | undefined;
  readonly target: Node | undefined;
}

/** The drawn segments of a set of routes, in the order of the routes and of their points. */
export interface DrawnSegments {
  /** The number of the painted segment of each drawn segment. A drawn segment with no length has the value -1. */
  readonly drawn: Int32Array;
  /** The numbers of the routes that draw each painted segment. */
  readonly owners: readonly (readonly number[])[];
}

/** A node near a segment, and its distance. */
interface Near {
  readonly node: Node;
  readonly d: number;
}

/** The near nodes of one segment, from the nearest one. */
interface Kept {
  readonly a: Point;
  readonly b: Point;
  readonly near: readonly Near[];
}

/** The largest count of near nodes that a `Clearances` keeps. An entry takes approximately 60 bytes. So the lists of a board of any size take approximately 60 MB or less. */
export const KEPT_MAX = 1_000_000;

/** A kept list costs as much memory as this count of its entries. */
const LIST_COST = 4;

/** This margin is larger than the rounding error of a distance near the cap. */
const GAP_SLACK = 1e-6;

/**
 * The clearances of a set of routes. The clearance of a route is the distance to the nearest node that is not one of its ends, up to `cap`.
 *
 * - On a dense board, many routes share one segment. So the near nodes of such a segment are found one time.
 * - A segment that one route draws has no second use, so its near nodes are not kept. On a large sparse board, each segment is of this kind.
 * - The kept lists have a limit (`max`). Above it, each route measures its own segments, with the same values.
 * - With a predicate sink, each segment of each route is measured again, because the sink counts the tests of each route.
 */
export class Clearances {
  readonly #nodes: Grid<Node>;
  readonly #cap: number;
  readonly #segments: DrawnSegments;
  readonly #max: number;
  readonly #lists = new Map<number, Kept[]>();
  #next = 0;
  #kept = 0;

  constructor(nodes: Grid<Node>, cap: number, segments: DrawnSegments, max: number = KEPT_MAX) {
    this.#nodes = nodes;
    this.#cap = cap;
    this.#segments = segments;
    this.#max = max;
  }

  /** The cost of the kept lists: the count of their entries, plus a fixed count for each list. */
  get kept(): number {
    return this.#kept;
  }

  /** This method gives the clearance of the next route. The caller gives each route one time, in the order of the drawn segments. */
  next(p: readonly Point[], ends: Ends): number {
    let c = this.#cap;
    for (let i = 1; i < p.length; i++) {
      const painted = this.#segments.drawn[this.#next++]!;
      const a = p[i - 1]!;
      const b = p[i]!;
      if (predicateSink !== null) {
        this.#nodes.querySegment(a, b, c, (n) => {
          if (n !== ends.source && n !== ends.target) c = Math.min(c, segmentBoxDistance(a, b, n.box));
        });
        continue;
      }
      const near = painted >= 0 && this.#segments.owners[painted]!.length > 1 ? this.#nearOf(painted, a, b) : undefined;
      if (near === undefined) {
        c = this.#direct(a, b, ends, c);
        continue;
      }
      for (const { node, d } of near) {
        if (d >= c) break;
        if (node !== ends.source && node !== ends.target) c = d;
      }
    }
    return c;
  }

  /** This method gives the smaller value of `c` and the distance from the segment `ab` to the nearest node that is not an end. */
  #direct(a: Point, b: Point, ends: Ends, c: number): number {
    this.#nodes.querySegment(a, b, c, (n) => {
      if (n === ends.source || n === ends.target || boxGap(a, b, n.box) > c + GAP_SLACK) return;
      c = Math.min(c, segmentBoxDistance(a, b, n.box));
    });
    return c;
  }

  /** This method gives the near nodes of a segment that several routes draw. It gives undefined when the kept lists are at their limit. */
  #nearOf(painted: number, a: Point, b: Point): readonly Near[] | undefined {
    // The ends of a painted segment are rounded. Two routes can draw it with other last digits or in the other direction, and each form keeps its own list.
    const forms = this.#lists.get(painted);
    const same = forms?.find((k) => k.a.x === a.x && k.a.y === a.y && k.b.x === b.x && k.b.y === b.y);
    if (same !== undefined) return same.near;
    if (this.#kept >= this.#max) return undefined;
    const near: Near[] = [];
    this.#nodes.querySegment(a, b, this.#cap, (node) => {
      if (boxGap(a, b, node.box) > this.#cap + GAP_SLACK) return;
      const d = segmentBoxDistance(a, b, node.box);
      if (d < this.#cap) near.push({ node, d });
    });
    near.sort((s, t) => s.d - t.d);
    this.#kept += near.length + LIST_COST;
    if (forms === undefined) this.#lists.set(painted, [{ a, b, near }]);
    else forms.push({ a, b, near });
    return near;
  }
}

/** This function gives the gap between the bounding box of the segment `ab` and a box, along the axis with the larger gap. The distance of the segment is not smaller. */
function boxGap(a: Point, b: Point, box: Box): number {
  const x = Math.max(box.x - Math.max(a.x, b.x), Math.min(a.x, b.x) - box.x - box.w);
  const y = Math.max(box.y - Math.max(a.y, b.y), Math.min(a.y, b.y) - box.y - box.h);
  return Math.max(x, y);
}

import { segmentHitsBox, type Box, type Point } from "../geom.ts";
import { Grid } from "../grid.ts";
import type { LevelLink } from "../model.ts";
import { markMoved } from "../through.ts";
import { boardGaps, type Boxed, type Gap } from "./index.ts";
import { cost, density, EPS, leftEdgeLanes, overlaps, stackLanes, type Piece } from "./pieces.ts";
import { doglegWays, greedyWays, laneCount, trackCrossings, wholeWays, type TrackWay } from "./tracks.ts";

/**
 * The lane order of the pieces of the links in one gap.
 *
 * - `links`: the order of the list of links. This order reads nothing of the board.
 * - `ends`: the pieces that turn to the near side at their two ends come first. The pieces that turn to the far side come last.
 * - `crossings`: the order with the fewest crossings between the pieces of the gap and the legs at their ends. A local search finds it.
 */
export type LaneOrder = "links" | "ends" | "crossings";

/** The lane orders of `gapLanes`, in the order of the benchmark. */
export const LANE_ORDERS: readonly LaneOrder[] = ["links", "ends", "crossings"];

/**
 * The rule that gives each piece of a gap its lane (its track), after the lane order.
 *
 * - `stack`: a piece goes one lane past each piece before it in the order that it overlaps. Thus two pieces that overlap keep their order.
 * - `left-edge`: the constrained left-edge rule of chip routing (EDA-004). Two pieces that overlap keep their order only where a swap adds crossings.
 *   The rule fills the lowest lane first, with the pieces sorted by their start. Two pieces that do not overlap can share a lane.
 * - `free`: the left-edge rule without the order. It gives the fewest lanes, but it can add crossings.
 * - `dogleg`: the left-edge rule, where a long piece can change its lane inside the gap (EDA-005). The option `maxJogs` limits the changes of one piece.
 * - `greedy`: a sweep along the gap (EDA-006). It uses the fewest lanes, and it moves a piece to another lane when that removes more than `jogCost` crossings.
 */
export type LaneTracks = "stack" | "left-edge" | "free" | "dogleg" | "greedy";

/** The lane rules of `gapLanes`, in the order of the benchmark. */
export const LANE_TRACKS: readonly LaneTracks[] = ["stack", "left-edge", "free", "dogleg", "greedy"];

/** The options of `gapLanes`. */
export interface GapLaneOptions {
  /** The largest distance between two lanes. A narrow gap puts its lanes nearer. The default is 4. */
  readonly spacing?: number;
  /** The lane order in each gap. The default is `crossings`. */
  readonly order?: LaneOrder;
  /** Two box edges nearer than this distance make one boundary of the sweep, as in `boardGaps`. The default is 0.5. */
  readonly snap?: number;
  /** The rule that gives each piece its lane. The default is `stack`. */
  readonly tracks?: LaneTracks;
  /** The most lane changes of one piece with the rule `dogleg`. The default is 1. */
  readonly maxJogs?: number;
  /**
   * The price of one lane change with the rule `greedy`, in crossings. A change must remove more crossings than its price. The default is 1.
   * One passed piece saves at most two crossings. So with 2 or more, no piece changes its lane.
   */
  readonly jogCost?: number;
  /**
   * The most lanes that the rule `greedy` adds to the density of a gap. The default is 0. A gap gets no more lanes than the rule `left-edge` gives it.
   * More free lanes give fewer crossings, so this option trades lanes for crossings.
   */
  readonly spareLanes?: number;
  /**
   * The shortest part of a piece that changes its lane, in lanes of the width `spacing`. The default is 0: a part can have any length.
   * The rules `dogleg` and `greedy` read it. It keeps two bends of a link apart, so an arc has room between them.
   */
  readonly minPart?: number;
  /**
   * The most passes over all gaps (EDA-013). The default is 1: each gap gets its lanes one time, from the links as they come.
   * Each later pass reads the lanes of the other gaps. So it also sees the crossings of two links that turn at the same junction of two gaps.
   * A gap gets new lanes only when they give fewer crossings. Thus no pass adds a crossing.
   * Only the order `crossings` with a rule that gives each piece one lane (`stack`, `left-edge` or `free`) has later passes.
   */
  readonly passes?: number;
}

/** The lanes of one gap: the axis and the place of the gap, and the number of lanes that its pieces use. */
export interface GapLaneCount {
  /** The axis that the gap opens along. */
  readonly axis: "x" | "y";
  /** The coordinate of the gap on its axis. */
  readonly at: number;
  /** The width of the gap. */
  readonly width: number;
  /** The number of lanes of the gap. */
  readonly lanes: number;
  /** The number of pieces in the gap: the legs of the links that run along it. */
  readonly pieces: number;
  /** The largest number of pieces that overlap at one place of the gap. No rule gives fewer lanes. */
  readonly density: number;
}

const ROUNDS = 8;

/**
 * This function gives each link that runs along a gap its own lane in the gap. The lanes of a gap are `spacing` apart, around its middle line.
 * A leg of a link moves across its gap only, so the link keeps its plugs and the axes of its legs.
 * When a move puts a link through more boxes than before, the link keeps its points.
 */
export function gapLanes(items: readonly Boxed[], links: readonly LevelLink[], options: GapLaneOptions = {}): LevelLink[] {
  return laneGaps(items, links, options).links;
}

/** This function gives the lanes of each gap that holds a piece of a link, with the options of `gapLanes`. A gap without a piece is not in the list. */
export function gapLaneCounts(items: readonly Boxed[], links: readonly LevelLink[], options: GapLaneOptions = {}): GapLaneCount[] {
  return laneGaps(items, links, options).counts;
}

/** One gap with its pieces, and the lanes of each piece. */
interface LaneGap {
  readonly gap: Gap;
  readonly pieces: readonly Piece[];
  readonly ways: readonly TrackWay[];
}

/** This function does the work of `gapLanes` and `gapLaneCounts`. It gives the moved links and the lanes of each gap. */
function laneGaps(items: readonly Boxed[], links: readonly LevelLink[], options: GapLaneOptions): { links: LevelLink[]; counts: GapLaneCount[] } {
  const spacing = Math.max(0, options.spacing ?? 4);
  const order = options.order ?? "crossings";
  const tracks = options.tracks ?? "stack";
  const moved = links.map((l) => l.points.map((p) => ({ x: p.x, y: p.y })));
  const gaps: LaneGap[] = [];
  /** This function moves each piece of a gap to its lane, and keeps the lanes of the gap. */
  const place = (at: number, gap: LaneGap): void => {
    const { axis, width } = gap.gap;
    const n = laneCount(gap.ways);
    const step = Math.min(spacing, width / (n + 1));
    gaps[at] = gap;
    gap.pieces.forEach((P, i) => {
      const way = gap.ways[i]!;
      const p = moved[P.link]!;
      const up = p[P.seg - 1]![other(axis)] <= p[P.seg]![other(axis)];
      p[up ? P.seg - 1 : P.seg]![axis] = laneAt(gap.gap, way[0]!.lane, n, step);
      p[up ? P.seg : P.seg - 1]![axis] = laneAt(gap.gap, way[way.length - 1]!.lane, n, step);
    });
  };
  for (const g of boardGaps(items, options.snap)) {
    if (g.width <= EPS) continue;
    const across = g.axis;
    const along = other(across);
    const lo = g.at - g.width;
    const hi = g.at;
    const pieces: Piece[] = [];
    links.forEach((l, li) => {
      const p = l.points;
      // The first and the last legs hold the plugs, so they do not move.
      for (let i = 2; i <= p.length - 2; i++) {
        const a = p[i - 1]!;
        const b = p[i]!;
        if (Math.abs(a[across] - b[across]) > EPS || a[across] <= lo + EPS || a[across] >= hi - EPS) continue;
        if (Math.abs(a[along] - b[along]) <= EPS) continue;
        pieces.push(pieceOf(p, li, i, across));
      }
    });
    if (pieces.length === 0) continue;
    const list = orderPieces(pieces, order);
    place(gaps.length, { gap: g, pieces: list, ways: waysOf(list, tracks, options, spacing) });
  }
  const passes = order === "crossings" && tracks !== "dogleg" && tracks !== "greedy" ? (options.passes ?? 1) : 1;
  for (let pass = 1; pass < passes; pass++) {
    let better = false;
    gaps.forEach((gap, k) => {
      // The other gaps gave their lanes, so the ends of each piece are at the lanes of those gaps now.
      const now = gap.pieces.map((P) => pieceOf(moved[P.link]!, P.link, P.seg, gap.gap.axis));
      const at = now.map((_, i) => i).sort((a, b) => gap.ways[a]![0]!.lane - gap.ways[b]![0]!.lane || a - b);
      const list = fewestCrossings(at.map((i) => now[i]!));
      const ways = waysOf(list, tracks, options, spacing);
      if (trackCrossings(list, ways) >= trackCrossings(now, gap.ways)) return;
      place(k, { gap: gap.gap, pieces: list, ways });
      better = true;
    });
    if (!better) break;
  }
  const counts = gaps.map(({ gap, pieces, ways }): GapLaneCount => ({ axis: gap.axis, at: gap.at, width: gap.width, lanes: laneCount(ways), pieces: pieces.length, density: density(pieces) }));
  jog(moved, gaps, spacing);
  const boxes = new Grid<Box>(Math.max(20, meanSide(items)));
  for (const i of items) boxes.add(i.box, i.box);
  const lanes = links.map((l, i) => (hits(boxes, moved[i]!) > hits(boxes, l.points) ? l : { ...l, points: moved[i]! }));
  return { links: markMoved(items, links, lanes), counts };
}

const other = (axis: "x" | "y"): "x" | "y" => (axis === "x" ? "y" : "x");

/** This function gives the place of the lane `lane` of `n` lanes that are `step` apart, around the middle line of the gap. */
const laneAt = (g: Gap, lane: number, n: number, step: number): number => (g.at - g.width + g.at) / 2 + (lane - (n - 1) / 2) * step;

/** This function gives the piece of the link `link` that ends at the point `seg` of its points `p`. The gap is on the axis `across`. */
function pieceOf(p: readonly Point[], link: number, seg: number, across: "x" | "y"): Piece {
  const along = other(across);
  const a = p[seg - 1]!;
  const b = p[seg]!;
  const side = (q: Point, r: Point): number => Math.sign(r[across] - q[across]);
  return {
    link,
    seg,
    lo: Math.min(a[along], b[along]),
    hi: Math.max(a[along], b[along]),
    turns: [
      [a[along], side(a, p[seg - 2]!)],
      [b[along], side(b, p[seg + 1]!)],
    ],
  };
}

/** This function gives the lanes of the pieces in lane order, with one of the rules. */
function waysOf(list: readonly Piece[], tracks: LaneTracks, options: GapLaneOptions, spacing: number): TrackWay[] {
  const minPart = Math.max(0, options.minPart ?? 0) * spacing;
  if (tracks === "dogleg") return doglegWays(list, Math.max(0, options.maxJogs ?? 1), minPart);
  if (tracks === "greedy") return greedyWays(list, Math.max(0, options.jogCost ?? 1), Math.max(0, options.spareLanes ?? 0), minPart);
  return wholeWays(list, tracks === "stack" ? stackLanes(list) : leftEdgeLanes(list, tracks === "left-edge"));
}

/**
 * This function adds the points of the lane changes to the links. It changes `moved`.
 * The ends of a piece can move with the lanes of the other gaps. So the place of a change keeps its share of the piece, and the link does not go back.
 */
function jog(moved: Point[][], gaps: readonly LaneGap[], spacing: number): void {
  const added = new Map<number, Map<number, Point[]>>();
  for (const { gap, pieces, ways } of gaps) {
    const n = laneCount(ways);
    const step = Math.min(spacing, gap.width / (n + 1));
    pieces.forEach((P, i) => {
      const way = ways[i]!;
      if (way.length < 2) return;
      const along = other(gap.axis);
      const a = moved[P.link]![P.seg - 1]!;
      const b = moved[P.link]![P.seg]!;
      const lo = Math.min(a[along], b[along]);
      const hi = Math.max(a[along], b[along]);
      const points = way.slice(1).flatMap((part, k) => {
        const at = lo + ((part.from - P.lo) * (hi - lo)) / (P.hi - P.lo);
        return [way[k]!.lane, part.lane].map((lane) => {
          const across = laneAt(gap, lane, n, step);
          return gap.axis === "x" ? { x: across, y: at } : { x: at, y: across };
        });
      });
      const own = added.get(P.link) ?? new Map<number, Point[]>();
      added.set(P.link, own.set(P.seg, a[along] <= b[along] ? points : points.reverse()));
    });
  }
  for (const [link, own] of added) moved[link] = moved[link]!.flatMap((p, i) => [...(own.get(i) ?? []), p]);
}

/** This function gives the pieces of one gap in lane order, from the near side to the far side. */
function orderPieces(pieces: readonly Piece[], order: LaneOrder): Piece[] {
  if (order === "links") return [...pieces];
  const sum = (P: Piece): number => P.turns.reduce((s, [, side]) => s + side, 0);
  const list = [...pieces].sort((P, Q) => sum(P) - sum(Q) || P.link - Q.link || P.seg - Q.seg);
  return order === "ends" ? list : fewestCrossings(list);
}

/** This function gives the pieces in the lane order of a local search. Each move puts one piece at the place that removes the most crossings, until no move removes one. */
function fewestCrossings(from: readonly Piece[]): Piece[] {
  const list = [...from];
  const n = list.length;
  const index = new Map(list.map((P, i) => [P, i]));
  const c: number[][] = list.map((P) => list.map((Q) => (P !== Q && overlaps(P, Q) ? cost(P, Q) : 0)));
  const at = (P: Piece, Q: Piece): number => c[index.get(P)!]![index.get(Q)!]!;
  for (let round = 0; round < ROUNDS; round++) {
    let better = false;
    for (let i = 0; i < n; i++) {
      const x = list[i]!;
      // The change of the crossings when `x` moves to the place `k`, for each `k`.
      let best = 0;
      let to = i;
      let d = 0;
      for (let k = i - 1; k >= 0; k--) {
        d += at(x, list[k]!) - at(list[k]!, x);
        if (d < best) [best, to] = [d, k];
      }
      d = 0;
      for (let k = i + 1; k < n; k++) {
        d += at(list[k]!, x) - at(x, list[k]!);
        if (d < best) [best, to] = [d, k];
      }
      if (to !== i) {
        list.splice(i, 1);
        list.splice(to, 0, x);
        better = true;
      }
    }
    if (!better) break;
  }
  return list;
}

/** This function gives the mean of the longer side of the boxes. */
function meanSide(items: readonly Boxed[]): number {
  let s = 0;
  for (const i of items) s += Math.max(i.box.w, i.box.h);
  return items.length ? s / items.length : 1;
}

/** This function counts the legs of a polyline that go through a box, for each box. */
function hits(boxes: Grid<Box>, p: readonly Point[]): number {
  let n = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1]!;
    const b = p[i]!;
    boxes.querySegment(a, b, 0, (box) => {
      if (segmentHitsBox(a, b, box)) n++;
    });
  }
  return n;
}

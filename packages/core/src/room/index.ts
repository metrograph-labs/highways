import { center, type Box, type Point } from "../geom.ts";
import { checkParents, framesOf, type Graph, type Node, type Router } from "../model.ts";
import { bendGrowth, type RoomBends } from "./bends.ts";
import { alongSpans, density, joinSpans, openedAt, probeWays, type Axis } from "./ways.ts";

export type { RoomBends } from "./bends.ts";
export { longStubs, type LongStubOptions } from "./stubs.ts";

/** An item with a box: a node of a graph, an item of a level or a box of a host layout. */
export interface Boxed {
  /** The id of the item. */
  readonly id: string;
  /** The box of the item. */
  readonly box: Box;
}

/** A link between two boxes. For a bundled link, `count` is the number of its edges. The default count is 1. */
export interface RoomLink {
  /** The id of the box where the link starts. */
  readonly source: string;
  /** The id of the box where the link stops. */
  readonly target: string;
  /** The number of edges of the link. */
  readonly count?: number;
}

/**
 * A gap of a board: a boundary of the sweep over the left or top edges of the boxes.
 * On the axis `x`, the gap is a vertical channel between two columns. On the axis `y`, it is a horizontal channel between two rows.
 */
export interface Gap {
  /** The axis that the gap opens along. */
  readonly axis: "x" | "y";
  /** The place of the gap in the order of the gaps on its axis, from 0. */
  readonly index: number;
  /** The coordinate where the boxes after the gap start, on the axis of the gap. */
  readonly at: number;
  /** The ids of the boxes that end at the near side of the gap. */
  readonly before: readonly string[];
  /** The ids of the boxes that start at the far side of the gap, at `at`. */
  readonly after: readonly string[];
  /** The current width of the gap: the distance from the nearest box edge before the gap to `at`. */
  readonly width: number;
  /** The number of lanes that the links need in the gap. */
  readonly lanes: number;
  /** The width that the gap needs: at least the current width, and at least `gutter + lanes × spacing`. */
  readonly need: number;
  /**
   * The move of each box along the axis for this gap, by the id of the box. A box that is not in the record does not move for this gap.
   * Without the record, each box after the gap moves by the growth of the gap: `need - width`.
   */
  readonly moves?: Readonly<Record<string, number>>;
}

/** The ways that `roomDemand` finds the lanes of each gap. */
export type RoomMethod = "routes" | "lines";

/** The options of `roomDemand` and `makeRoom`. */
export interface RoomOptions {
  /** The smallest width of each gap. The default is 8. */
  readonly gutter?: number;
  /** The width of one lane: the distance between two lines that run side by side. The default is 4. */
  readonly spacing?: number;
  /**
   * The largest growth of the board on each axis, as a share of its size. The default is `Infinity`.
   * When the lanes need more, each gap gets its gutter, and the lanes share the rest in proportion.
   */
  readonly maxGrowth?: number;
  /**
   * The way to find the lanes. The default is `routes`.
   * With `routes`, the function routes the links one time on the board with each gap open to the gutter.
   * The lanes of a gap are the most routes that run along the gap side by side.
   * With `lines`, the lanes of a gap are the straight lines between the centers of the boxes that cross the gap.
   */
  readonly method?: RoomMethod;
  /** The router of the method `routes`. Without it, the links go as the links of a zoom level (`levelLinks`), with the margin `gutter / 2`. */
  readonly router?: Router;
  /** With `count`, a link takes one lane for each of its edges. With `link`, the default, a link takes one lane. */
  readonly lanes?: "link" | "count";
  /** Two box edges nearer than this distance make one boundary of the sweep. The default is 0.5. */
  readonly snap?: number;
  /**
   * The number of passes of the demand. The default is 1.
   * Each pass after the first finds the lanes again on the board that the passes before it opened, and adds the growth that it needs.
   * The limit `maxGrowth` applies to the sum of the passes.
   */
  readonly passes?: number;
  /**
   * The room for the bends of the bundles (HWC-D). Without it, the default, the demand counts only the lanes of the links.
   * With it, the router of `bends` routes the open board. Each leg of a bundle that is too short for its arcs grows by a gap.
   * The limit `maxGrowth` applies to the sum of the growth of the links and of the bends.
   */
  readonly bends?: RoomBends;
}

/** The demand of a board and the board with its gaps open. */
export interface Room<T extends Boxed> {
  /** The gaps of the board with their demands. */
  readonly gaps: readonly Gap[];
  /** The items with their boxes on the open board. */
  readonly items: T[];
}

const DEFAULT_GUTTER = 8;
const DEFAULT_SPACING = 4;
const DEFAULT_SNAP = 0.5;

const lo = (b: Box, a: Axis): number => (a === "x" ? b.x : b.y);
const len = (b: Box, a: Axis): number => (a === "x" ? b.w : b.h);

/**
 * This function gives the gaps of a board. A sweep over each axis sorts the left (or top) edges of the boxes.
 * Each distinct edge after the first is a gap. The `lanes` of each gap are 0, and its `need` is its current width.
 */
export function boardGaps(items: readonly Boxed[], snap: number = DEFAULT_SNAP): Gap[] {
  return [...axisGaps(items, "x", snap), ...axisGaps(items, "y", snap)];
}

function axisGaps(items: readonly Boxed[], axis: Axis, snap: number): Gap[] {
  const starts = [...new Set(items.map((i) => lo(i.box, axis)))].sort((u, v) => u - v);
  const bounds: number[] = [];
  for (const s of starts) if (bounds.length === 0 || s - bounds[bounds.length - 1]! > snap) bounds.push(s);
  const after: string[][] = bounds.map(() => []);
  for (const i of items) after[lastAtOrBefore(bounds, lo(i.box, axis) + snap)]!.push(i.id);
  const ends = items.map((i) => ({ id: i.id, end: lo(i.box, axis) + len(i.box, axis) })).sort((u, v) => u.end - v.end);
  const gaps: Gap[] = [];
  let k = 0;
  for (let n = 1; n < bounds.length; n++) {
    const at = bounds[n]!;
    // The nearest box edge before the gap is the largest end at or before the boundary.
    while (k < ends.length && ends[k]!.end <= at + snap) k++;
    const near = k > 0 ? ends[k - 1]!.end : at;
    const before: string[] = [];
    for (let j = k - 1; j >= 0 && ends[j]!.end >= near - snap; j--) before.push(ends[j]!.id);
    gaps.push({ axis, index: n - 1, at, before: before.reverse(), after: after[n]!, width: Math.max(0, at - near), lanes: 0, need: Math.max(0, at - near) });
  }
  return gaps;
}

/** This function gives the index of the last value of the sorted list `v` that is at or before `x`, or 0. */
function lastAtOrBefore(v: readonly number[], x: number): number {
  let a = 0;
  let b = v.length - 1;
  while (a < b) {
    const m = (a + b + 1) >> 1;
    if (v[m]! <= x) a = m;
    else b = m - 1;
  }
  return a;
}

/**
 * This function moves the boxes apart, so that each gap gets the width `need`. The boxes keep their size, their order and their alignment.
 * A box moves by the sum of the growth of each gap at or before its left (or top) edge. Thus a grid stays a grid.
 * The function moves no box nearer to another box, so it makes no overlap.
 *
 * A gap with `moves` moves only the boxes of its record, by the distances of the record. The strategy of that gap makes sure that no overlap comes.
 */
export function openGaps<T extends Boxed>(items: readonly T[], gaps: readonly Gap[], snap: number = DEFAULT_SNAP): T[] {
  const shift = (axis: Axis): ((i: Boxed) => number) => {
    const list = gaps.filter((g) => g.axis === axis && !g.moves).sort((u, v) => u.at - v.at);
    const own = gaps.flatMap((g) => (g.axis === axis && g.moves ? [g.moves] : []));
    const at = list.map((g) => g.at);
    const sum: number[] = [];
    let s = 0;
    for (const g of list) sum.push((s += Math.max(0, g.need - g.width)));
    return ({ id, box }) => {
      const v = lo(box, axis);
      const lines = list.length === 0 || at[0]! > v + snap ? 0 : sum[lastAtOrBefore(at, v + snap)]!;
      return own.reduce((t, moves) => t + (Object.hasOwn(moves, id) ? moves[id]! : 0), lines);
    };
  };
  const sx = shift("x");
  const sy = shift("y");
  return items.map((i) => ({ ...i, box: { ...i.box, x: i.box.x + sx(i), y: i.box.y + sy(i) } }));
}

/**
 * This function gives the room that the links need in each gap of the board.
 * The lanes of a gap come from the `method` of the options. The need of a gap is `gutter + lanes × spacing`, and not less than its current width.
 */
export function roomDemand(items: readonly Boxed[], links: readonly RoomLink[], options: RoomOptions = {}): Gap[] {
  const gutter = options.gutter ?? DEFAULT_GUTTER;
  const snap = options.snap ?? DEFAULT_SNAP;
  const passes = Math.max(1, Math.floor(options.passes ?? 1));
  let total = demandOnce(items, links, options);
  for (let p = 1; p < passes; p++) {
    // The next pass measures the board that the passes before it opened. Its gaps are the same gaps, in the same order.
    const next = demandOnce(openGaps(items, total, snap), links, options);
    if (next.length !== total.length || next.some((g, i) => g.axis !== total[i]!.axis)) break;
    total = total.map((g, i) => ({ ...g, lanes: Math.max(g.lanes, next[i]!.lanes), need: g.need + Math.max(0, next[i]!.need - next[i]!.width) }));
  }
  if (options.bends) total = withBends(items, links, total, options.bends, snap);
  return capGrowth(items, total, gutter, options.maxGrowth ?? Infinity);
}

/**
 * This function adds the growth for the bends of the bundles to the need of each gap. Each pass routes the board with each gap open to its need.
 * The open board has the same gaps in the same order. So the growth of each gap adds to the need of that gap.
 */
export function withBends(items: readonly Boxed[], links: readonly RoomLink[], gaps: readonly Gap[], bends: RoomBends, snap: number = DEFAULT_SNAP): Gap[] {
  let total = [...gaps];
  const passes = Math.max(1, Math.floor(bends.passes ?? 1));
  for (let p = 0; p < passes; p++) {
    const board = openGaps(items, total, snap);
    const open = boardGaps(board, snap);
    if (open.length !== total.length || open.some((g, i) => g.axis !== total[i]!.axis)) break;
    const grow = bendGrowth(board, links, open, bends, snap);
    if (grow.every((g) => g <= 0)) break;
    total = total.map((g, i) => (grow[i]! > 0 ? { ...g, need: g.need + grow[i]! } : g));
  }
  return total;
}

/** This function gives the demand of one pass, without the limit `maxGrowth`. */
function demandOnce(items: readonly Boxed[], links: readonly RoomLink[], options: RoomOptions): Gap[] {
  const gutter = options.gutter ?? DEFAULT_GUTTER;
  const spacing = options.spacing ?? DEFAULT_SPACING;
  const snap = options.snap ?? DEFAULT_SNAP;
  const weight = (l: RoomLink): number => (options.lanes === "count" ? Math.max(1, l.count ?? 1) : 1);
  const gaps = boardGaps(items, snap);
  const lanes = (options.method ?? "routes") === "lines" ? lineLanes(items, links, gaps, weight) : routeLanes(items, links, gaps, gutter, snap, weight, options.router);
  return gaps.map((g, i) => ({ ...g, lanes: lanes[i]!, need: Math.max(g.width, gutter + lanes[i]! * spacing) }));
}

/** This function gives the demand of the board and the board with each gap open to its need. */
export function makeRoom<T extends Boxed>(items: readonly T[], links: readonly RoomLink[], options: RoomOptions = {}): Room<T> {
  const gaps = roomDemand(items, links, options);
  return { gaps, items: openGaps(items, gaps, options.snap ?? DEFAULT_SNAP) };
}

/**
 * This function opens the gaps of the board of a graph, and gives its nodes in the same sequence. `run` gives the gaps, for example from a room strategy.
 * A frame is one box of the board, and each node in it moves with it. Thus a row stays in its card, at the same place.
 * An edge of a node in a frame is a link of the outermost frame of that node. An edge in one frame is no link.
 *
 * A graph without `parent` gives each node to `run`. The function throws a `RangeError` for a parent that names no node, and for a cycle of parents.
 */
export function openBoard(graph: Graph, run: (input: { readonly items: readonly Node[]; readonly links: readonly RoomLink[] }) => readonly Gap[], snap: number = DEFAULT_SNAP): Node[] {
  if (!graph.nodes.some((n) => n.parent !== undefined)) return openGaps(graph.nodes, run({ items: graph.nodes, links: roomLinks(graph) }), snap);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  checkParents(graph, byId);
  const outer = new Map(graph.nodes.map((n) => [n.id, framesOf(byId, n.id).at(-1) ?? n.id]));
  const items = graph.nodes.filter((n) => n.parent === undefined);
  const edges = graph.edges.map((e) => ({ ...e, source: { node: outer.get(e.source.node) ?? e.source.node }, target: { node: outer.get(e.target.node) ?? e.target.node } }));
  const open = new Map(openGaps(items, run({ items, links: roomLinks({ nodes: items, edges }) }), snap).map((n) => [n.id, n.box]));
  return graph.nodes.map((n) => {
    const frame = outer.get(n.id)!;
    const [from, to] = [byId.get(frame)!.box, open.get(frame)!];
    return { ...n, box: { ...n.box, x: n.box.x + to.x - from.x, y: n.box.y + to.y - from.y } };
  });
}

/** This function gives the links between the nodes of a graph, with the count of the edges of each pair. A loop does not count. */
export function roomLinks(graph: Graph): RoomLink[] {
  const byPair = new Map<string, { source: string; target: string; count: number }>();
  for (const e of graph.edges) {
    const [s, t] = [e.source.node, e.target.node];
    if (s === t) continue;
    const key = s < t ? `${s}\u0000${t}` : `${t}\u0000${s}`;
    const known = byPair.get(key);
    if (known) known.count++;
    else byPair.set(key, { source: s, target: t, count: 1 });
  }
  return [...byPair.values()];
}

/** This function counts, for each gap, the straight lines between the centers of the boxes of a link that cross the gap. */
function lineLanes(items: readonly Boxed[], links: readonly RoomLink[], gaps: readonly Gap[], weight: (l: RoomLink) => number): number[] {
  const byId = new Map(items.map((i) => [i.id, center(i.box)]));
  return gaps.map((g) => {
    let n = 0;
    for (const l of links) {
      const a = byId.get(l.source);
      const b = byId.get(l.target);
      if (a && b && Math.min(a[g.axis], b[g.axis]) < g.at && Math.max(a[g.axis], b[g.axis]) > g.at) n += weight(l);
    }
    return n;
  });
}

/**
 * This function routes the links one time on the board with each gap open to the gutter.
 * The lanes of a gap are the largest number of routes that run along the gap at one place.
 * A piece of a route goes along a gap when it is in the channel of the gap.
 * It must also go farther along the gap than across it.
 */
function routeLanes(
  items: readonly Boxed[],
  links: readonly RoomLink[],
  gaps: readonly Gap[],
  gutter: number,
  snap: number,
  weight: (l: RoomLink) => number,
  router: Router | undefined,
): number[] {
  const probeGaps = gaps.map((g) => ({ ...g, need: Math.max(g.width, gutter) }));
  const probe = openGaps(items, probeGaps, snap);
  const ways = probeWays(probe, links, gutter, router);
  return probeGaps.map((g) => {
    // The channel of the gap on the probe board.
    const hi = openedAt(g, probeGaps, snap);
    return lanesAlong(ways, g.axis, hi - g.need, hi, (i) => weight(links[i]!));
  });
}

/**
 * This function gives the need of each gap of a board for routes that are already there. It routes nothing and moves nothing.
 * A gap with a route that goes along it needs `gutter + lanes × spacing`, and not less than its width. Another gap needs its width.
 * Each way takes one lane. With `weight`, the way at the index `i` takes `weight(i)` lanes, and the value can have a fraction.
 */
export function routeGaps(items: readonly Boxed[], ways: readonly (readonly Point[])[], options: Pick<RoomOptions, "gutter" | "spacing" | "snap"> & { readonly weight?: (i: number) => number } = {}): Gap[] {
  const gutter = options.gutter ?? DEFAULT_GUTTER;
  const spacing = options.spacing ?? DEFAULT_SPACING;
  return boardGaps(items, options.snap ?? DEFAULT_SNAP).map((g) => {
    const lanes = lanesAlong(ways, g.axis, g.at - g.width, g.at, options.weight ?? (() => 1));
    return { ...g, lanes, need: lanes > 0 ? Math.max(g.width, gutter + lanes * spacing) : g.width };
  });
}

/** This function gives the largest sum of the weights of the ways that go along the channel from `lo` to `hi` at one place. */
function lanesAlong(ways: readonly (readonly Point[])[], axis: Axis, lo: number, hi: number, weight: (i: number) => number): number {
  const spans: { from: number; to: number; w: number }[] = [];
  ways.forEach((points, i) => {
    for (const [from, to] of joinSpans(alongSpans(points, axis, lo, hi))) spans.push({ from, to, w: weight(i) });
  });
  return density(spans);
}

/** This function gives the size of the board on an axis: from the first box edge to the last one. A board without boxes gives 0. */
export function boardSpan(items: readonly Boxed[], axis: "x" | "y"): number {
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const i of items) {
    x0 = Math.min(x0, lo(i.box, axis));
    x1 = Math.max(x1, lo(i.box, axis) + len(i.box, axis));
  }
  return Math.max(0, x1 - x0);
}

/**
 * This function keeps the growth of the board on each axis at most `maxGrowth` times its size.
 * Each gap keeps its gutter. The lanes of all gaps of the axis share the rest of the growth in proportion.
 */
function capGrowth(items: readonly Boxed[], gaps: Gap[], gutter: number, maxGrowth: number): Gap[] {
  if (!Number.isFinite(maxGrowth)) return gaps;
  const out = [...gaps];
  for (const axis of ["x", "y"] as const) {
    const budget = Math.max(0, maxGrowth) * boardSpan(items, axis);
    let base = 0;
    let spare = 0;
    for (const g of gaps) {
      if (g.axis !== axis) continue;
      const b = Math.max(0, gutter - g.width);
      base += b;
      spare += Math.max(0, g.need - g.width - b);
    }
    if (base + spare <= budget || spare === 0) continue;
    const f = Math.max(0, (budget - base) / spare);
    gaps.forEach((g, i) => {
      if (g.axis !== axis) return;
      const b = Math.max(0, gutter - g.width);
      out[i] = { ...g, need: g.width + b + f * Math.max(0, g.need - g.width - b) };
    });
  }
  return out;
}

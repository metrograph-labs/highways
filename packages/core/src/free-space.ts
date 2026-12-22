// The exact free regions of a set of boxes, and a way in them. The levels use the way for a link that goes through a box, and the measures use the regions.
// `free-regions.ts` gives the regions of padded boxes with a slack, for the sight tests of the corner graph. It answers "no sight line" and gives no way.
import { dist, type Box, type Point } from "./geom.ts";
import { MinHeap } from "./visibility.ts";

/** This function tells if the box `a` holds the whole box `b`. Then `a` is a frame of `b`, and each way to `b` goes through `a`. */
export const holdsBox = (a: Box, b: Box): boolean => a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h;

/** The free regions of a level. Each free cell of the table has a label, and blocked cells have -1. */
export interface FreeSpace {
  /** This function gives the labels of the free cells that touch the box along a side. */
  around(box: Box): ReadonlySet<number>;
  /**
   * This function gives a way from the boundary of the box `a` to the boundary of the box `b`. The way goes through no box. With no such way, the value is `undefined`.
   * The two boxes are boxes of the table. Each leg is parallel to an axis and goes through the middle of the free cells.
   * The way is short, but it is not the shortest one: the distances are between the middles of the cells, and each bend costs `bend`.
   */
  way(a: Box, b: Box, bend?: number): Point[] | undefined;
}

/**
 * This function gives the free regions of the plane outside `boxes`. The table uses the edges of the boxes as its lines, so the regions are exact.
 * Two boxes that touch close the gap between them, and two boxes that meet only at a corner close it too.
 *
 * @param boxes - The boxes.
 * @param rim - The width of the free ring around all the boxes. A way around the outside goes through the middle of the ring.
 */
export function freeSpace(boxes: readonly Box[], rim = 1): FreeSpace {
  const lines = (a: number[]): number[] => [...new Set(a)].sort((p, q) => p - q);
  const edgesX = boxes.flatMap((b) => [b.x, b.x + b.w]);
  const edgesY = boxes.flatMap((b) => [b.y, b.y + b.h]);
  const xs = lines([...edgesX, Math.min(0, ...edgesX) - rim, Math.max(0, ...edgesX) + rim]);
  const ys = lines([...edgesY, Math.min(0, ...edgesY) - rim, Math.max(0, ...edgesY) + rim]);
  const indexX = new Map(xs.map((x, i) => [x, i] as const));
  const indexY = new Map(ys.map((y, i) => [y, i] as const));
  const cols = xs.length - 1;
  const rows = ys.length - 1;
  const span = (cols + 1) * (rows + 1);
  const cover = new Int32Array(span);
  for (const b of boxes) {
    const i0 = indexX.get(b.x)!;
    const i1 = indexX.get(b.x + b.w)!;
    const j0 = indexY.get(b.y)!;
    const j1 = indexY.get(b.y + b.h)!;
    cover[j0 * (cols + 1) + i0]!++;
    cover[j0 * (cols + 1) + i1]!--;
    cover[j1 * (cols + 1) + i0]!--;
    cover[j1 * (cols + 1) + i1]!++;
  }
  for (let j = 0; j <= rows; j++) for (let i = 1; i <= cols; i++) cover[j * (cols + 1) + i]! += cover[j * (cols + 1) + i - 1]!;
  for (let i = 0; i <= cols; i++) for (let j = 1; j <= rows; j++) cover[j * (cols + 1) + i]! += cover[(j - 1) * (cols + 1) + i]!;
  const label = new Int32Array(cols * rows).fill(-2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (cover[j * (cols + 1) + i]! > 0) label[j * cols + i] = -1;
  /** The middles of the cells of each axis. */
  const midX = Float64Array.from({ length: cols }, (_, i) => (xs[i]! + xs[i + 1]!) / 2);
  const midY = Float64Array.from({ length: rows }, (_, j) => (ys[j]! + ys[j + 1]!) / 2);
  const stack: number[] = [];
  let next = 0;
  for (let start = 0; start < label.length; start++) {
    if (label[start] !== -2) continue;
    label[start] = next;
    stack.push(start);
    while (stack.length > 0) {
      const c = stack.pop()!;
      const i = c % cols;
      const near = [i > 0 ? c - 1 : -1, i < cols - 1 ? c + 1 : -1, c >= cols ? c - cols : -1, c + cols < label.length ? c + cols : -1];
      for (const n of near)
        if (n >= 0 && label[n] === -2) {
          label[n] = next;
          stack.push(n);
        }
    }
    next++;
  }
  /** This function gives each free cell on a side of a box, with the point of that side in the middle of the cell. */
  const doors = (box: Box): { readonly cell: number; readonly at: Point; readonly dir: number }[] => {
    const out: { cell: number; at: Point; dir: number }[] = [];
    const [i0, i1, j0, j1] = [indexX.get(box.x)!, indexX.get(box.x + box.w)!, indexY.get(box.y)!, indexY.get(box.y + box.h)!];
    const add = (i: number, j: number, at: Point, dir: number): void => {
      const cell = j * cols + i;
      if (label[cell]! >= 0) out.push({ cell, at, dir });
    };
    for (let j = j0; j < j1; j++) {
      add(i0 - 1, j, { x: box.x, y: midY[j]! }, 0);
      add(i1, j, { x: box.x + box.w, y: midY[j]! }, 0);
    }
    for (let i = i0; i < i1; i++) {
      add(i, j0 - 1, { x: midX[i]!, y: box.y }, 1);
      add(i, j1, { x: midX[i]!, y: box.y + box.h }, 1);
    }
    return out;
  };
  const middle = (cell: number): Point => ({ x: midX[cell % cols]!, y: midY[Math.floor(cell / cols)]! });
  /** The costs and the steps of the search. The first call of `way` makes them, and each call leaves them clean for the next one. */
  let states: { readonly cost: Float64Array; readonly before: Int32Array } | undefined;
  return {
    way(a: Box, b: Box, bend = 0): Point[] | undefined {
      const goals = new Map<number, { at: Point; dir: number }[]>();
      for (const d of doors(b)) goals.set(d.cell, [...(goals.get(d.cell) ?? []), d]);
      const regions = new Set([...goals.keys()].map((g) => label[g]!));
      const from = doors(a).filter((d) => regions.has(label[d.cell]!));
      if (from.length === 0) return undefined;
      // A state is a cell with the axis of the way into it: 0 is along x, and 1 is along y.
      const { cost, before } = (states ??= { cost: new Float64Array(2 * label.length).fill(Infinity), before: new Int32Array(2 * label.length).fill(-1) });
      const touched: number[] = [];
      const start = new Map<number, Point>();
      const heap = new MinHeap();
      /** This function gives the least length of a way from the point to `b`, because each leg is parallel to an axis. So the first end that leaves the heap is the best. */
      const rest = (x: number, y: number): number => Math.max(b.x - x, 0, x - b.x - b.w) + Math.max(b.y - y, 0, y - b.y - b.h);
      const reach = (state: number, c: number, from: number): void => {
        if (c >= cost[state]!) return;
        if (cost[state] === Infinity) touched.push(state);
        cost[state] = c;
        before[state] = from;
        const cell = state >> 1;
        heap.push(c + rest(midX[cell % cols]!, midY[Math.floor(cell / cols)]!), state);
      };
      for (const d of from) {
        const state = 2 * d.cell + d.dir;
        const c = dist(d.at, middle(d.cell));
        if (c < cost[state]!) start.set(state, d.at);
        reach(state, c, -1);
      }
      let best: { state: number; at: Point } | undefined;
      let least = Infinity;
      while (heap.size > 0 && heap.topKey < least) {
        const top = heap.topKey;
        const state = heap.pop();
        const cell = state >> 1;
        const dir = state & 1;
        const i = cell % cols;
        const j = Math.floor(cell / cols);
        const [x, y] = [midX[i]!, midY[j]!];
        const key = cost[state]!;
        if (top > key + rest(x, y)) continue;
        for (const g of goals.get(cell) ?? []) {
          const total = key + dist({ x, y }, g.at) + (g.dir === dir ? 0 : bend);
          if (total < least) {
            least = total;
            best = { state, at: g.at };
          }
        }
        const step = (n: number, to: number, long: number): void => {
          if (label[n]! >= 0) reach(2 * n + to, key + long + (to === dir ? 0 : bend), state);
        };
        if (i > 0) step(cell - 1, 0, x - midX[i - 1]!);
        if (i < cols - 1) step(cell + 1, 0, midX[i + 1]! - x);
        if (j > 0) step(cell - cols, 1, y - midY[j - 1]!);
        if (j < rows - 1) step(cell + cols, 1, midY[j + 1]! - y);
      }
      const out: Point[] = [];
      if (best !== undefined) {
        out.push(best.at);
        let state = best.state;
        for (; before[state] !== -1; state = before[state]!) out.push(middle(state >> 1));
        out.push(middle(state >> 1), start.get(state)!);
      }
      for (const state of touched) {
        cost[state] = Infinity;
        before[state] = -1;
      }
      return best === undefined ? undefined : out.reverse();
    },
    around(box: Box): ReadonlySet<number> {
      const out = new Set<number>();
      const i0 = indexX.get(box.x)!;
      const i1 = indexX.get(box.x + box.w)!;
      const j0 = indexY.get(box.y)!;
      const j1 = indexY.get(box.y + box.h)!;
      const add = (i: number, j: number): void => {
        const l = label[j * cols + i]!;
        if (l >= 0) out.add(l);
      };
      for (let j = j0; j < j1; j++) {
        add(i0 - 1, j);
        add(i1, j);
      }
      for (let i = i0; i < i1; i++) {
        add(i, j0 - 1);
        add(i, j1);
      }
      return out;
    },
  };
}

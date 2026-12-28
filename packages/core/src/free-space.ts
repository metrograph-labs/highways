// The exact free regions of a set of boxes, and a way in them. The levels use the way for a link that goes through a box, and the measures use the regions.
// `free-regions.ts` gives the regions of padded boxes with a slack, for the sight tests of the corner graph. It answers "no sight line" and gives no way.
import { dist, type Box, type Point } from "./geom.ts";

/** The count of the buckets that the queue of a search uses for a distance equal to the width and the height of the table. */
const BUCKETS = 1000;

/**
 * A queue of states by key, in buckets of one width. A state comes out before each state of a later bucket, and the order in a bucket is last in, first out.
 * A push and a pop have a fixed cost, and a heap has a cost that grows with its size. A search that lowers the cost of a state pushes that state again.
 * Each bucket is a chain in typed arrays, so a queue that a search uses again makes no garbage.
 */
class BucketQueue {
  readonly #width: number;
  /** The last entry of each bucket, or -1. */
  #last = new Int32Array(2 * BUCKETS).fill(-1);
  /** The state of each entry, and the entry before it in its bucket. */
  #state = new Int32Array(1024);
  #under = new Int32Array(1024);
  #entries = 0;
  #first = 0;
  size = 0;

  constructor(width: number) {
    this.#width = width;
  }

  push(key: number, state: number): void {
    const k = Math.floor(key / this.#width);
    if (k >= this.#last.length) this.#last = grown(this.#last, k + 1, -1);
    if (this.#entries === this.#state.length) {
      this.#state = grown(this.#state, this.#entries + 1, 0);
      this.#under = grown(this.#under, this.#entries + 1, 0);
    }
    if (this.size === 0 || k < this.#first) this.#first = k;
    this.#state[this.#entries] = state;
    this.#under[this.#entries] = this.#last[k]!;
    this.#last[k] = this.#entries++;
    this.size++;
  }

  /** This method gives a key that is not more than the key of each state in the queue. The queue must not be empty. */
  floor(): number {
    while (this.#last[this.#first] === -1) this.#first++;
    return this.#first * this.#width;
  }

  /** This method removes one state of the first bucket and gives it. The queue must not be empty. */
  pop(): number {
    this.floor();
    const entry = this.#last[this.#first]!;
    this.#last[this.#first] = this.#under[entry]!;
    this.size--;
    return this.#state[entry]!;
  }

  /** This method makes the queue empty for the next search. */
  clear(): void {
    this.#last.fill(-1);
    this.#entries = 0;
    this.size = 0;
  }
}

/** This function gives a longer copy of the array, with `least` places or more. Each new place has the value `fill`. */
function grown(a: Int32Array<ArrayBuffer>, least: number, fill: number): Int32Array<ArrayBuffer> {
  const out = new Int32Array(Math.max(least, 2 * a.length)).fill(fill, a.length);
  out.set(a);
  return out;
}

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
  /** The count of the states that the searches of `way` visited up to this time. A state is a free cell with an axis. */
  readonly visited: number;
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
  /** The width of a bucket. It follows the size of the table, so the unit of the coordinates does not change the count of the buckets. */
  const width = (xs[cols]! - xs[0]! + ys[rows]! - ys[0]!) / BUCKETS || 1;
  let visited = 0;
  /** The costs and the steps of the search. The first call of `way` makes them, and each call leaves them clean for the next one. */
  let states: { readonly cost: Float64Array; readonly before: Int32Array; readonly touched: Int32Array; readonly queue: BucketQueue } | undefined;
  return {
    get visited() {
      return visited;
    },
    way(a: Box, b: Box, bend = 0): Point[] | undefined {
      const goals = new Map<number, { at: Point; dir: number }[]>();
      /** The longest distance from a side of `b` to the middle of a cell at that side. A cell that is farther from `b` is no goal. */
      let nearest = 0;
      for (const d of doors(b)) {
        goals.set(d.cell, [...(goals.get(d.cell) ?? []), d]);
        nearest = Math.max(nearest, dist(d.at, middle(d.cell)));
      }
      const regions = new Set([...goals.keys()].map((g) => label[g]!));
      const from = doors(a).filter((d) => regions.has(label[d.cell]!));
      if (from.length === 0) return undefined;
      // A state is a cell with the axis of the way into it: 0 is along x, and 1 is along y.
      const size = 2 * label.length;
      const { cost, before, touched, queue } = (states ??= {
        cost: new Float64Array(size).fill(Infinity),
        before: new Int32Array(size).fill(-1),
        touched: new Int32Array(size),
        queue: new BucketQueue(width),
      });
      let reached = 0;
      const start = new Map<number, Point>();
      // The least distance to `b` along each axis. Each leg is parallel to an axis, so the rest of a way is not less than the two distances.
      const restX = midX.map((x) => Math.max(b.x - x, x - (b.x + b.w), 0));
      const restY = midY.map((y) => Math.max(b.y - y, y - (b.y + b.h), 0));
      /** This function gives the least cost of the rest of the way. A way that must still move on the other axis also bends one time. */
      const rest = (i: number, j: number, dir: number): number => restX[i]! + restY[j]! + ((dir === 0 ? restY[j]! : restX[i]!) > 0 ? bend : 0);
      /**
       * This function puts a state in the queue when `c` is less than its cost before. The key adds the least cost of the rest of the way.
       * A state that costs no less than the other axis of its cell and one bend gives no better way, so the search drops it.
       */
      const reach = (cell: number, i: number, j: number, dir: number, sum: number, from: number): void => {
        // The sum can be less than the cost of `from` by its rounding. The links can then make a ring, so a step costs no less than nothing.
        const c = from === -1 ? sum : Math.max(sum, cost[from]!);
        const state = 2 * cell + dir;
        const old = cost[state]!;
        if (c >= old || c >= cost[state ^ 1]! + bend) return;
        if (old === Infinity) touched[reached++] = state;
        cost[state] = c;
        before[state] = from;
        queue.push(c + rest(i, j, dir), state);
      };
      for (const d of from) {
        const state = 2 * d.cell + d.dir;
        const c = dist(d.at, middle(d.cell));
        if (c < cost[state]!) start.set(state, d.at);
        reach(d.cell, d.cell % cols, Math.floor(d.cell / cols), d.dir, c, -1);
      }
      let best: { state: number; at: Point } | undefined;
      let least = Infinity;
      // No step lowers the key. So no state in the queue gives a better way when the floor of the queue is not less than the best end.
      while (queue.size > 0 && queue.floor() < least) {
        const state = queue.pop();
        const cell = state >> 1;
        const dir = state & 1;
        const key = cost[state]!;
        if (key >= cost[state ^ 1]! + bend) continue;
        visited++;
        const i = cell % cols;
        const j = (cell - i) / cols;
        const x = midX[i]!;
        const y = midY[j]!;
        if (restX[i]! + restY[j]! <= nearest)
          for (const g of goals.get(cell) ?? []) {
            const total = key + dist({ x, y }, g.at) + (g.dir === dir ? 0 : bend);
            if (total < least) {
              least = total;
              best = { state, at: g.at };
            }
          }
        const along = key + (dir === 0 ? 0 : bend);
        const across = key + (dir === 1 ? 0 : bend);
        if (i > 0 && label[cell - 1]! >= 0) reach(cell - 1, i - 1, j, 0, along + x - midX[i - 1]!, state);
        if (i < cols - 1 && label[cell + 1]! >= 0) reach(cell + 1, i + 1, j, 0, along + midX[i + 1]! - x, state);
        if (j > 0 && label[cell - cols]! >= 0) reach(cell - cols, i, j - 1, 1, across + y - midY[j - 1]!, state);
        if (j < rows - 1 && label[cell + cols]! >= 0) reach(cell + cols, i, j + 1, 1, across + midY[j + 1]! - y, state);
      }
      const out: Point[] = [];
      if (best !== undefined) {
        out.push(best.at);
        let state = best.state;
        for (; before[state] !== -1; state = before[state]!) out.push(middle(state >> 1));
        out.push(middle(state >> 1), start.get(state)!);
      }
      queue.clear();
      for (const state of touched.subarray(0, reached)) {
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

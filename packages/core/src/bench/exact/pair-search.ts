import type { Point } from "../../geom.ts";

/** A binary heap of node indexes by a key, smallest first. A node can be in the heap more than one time. The search skips an old entry. */
class NodeHeap {
  #key: Float64Array = new Float64Array(64);
  #node: Int32Array = new Int32Array(64);
  size = 0;

  push(key: number, node: number): void {
    if (this.size === this.#key.length) {
      const k = new Float64Array(2 * this.size);
      k.set(this.#key);
      this.#key = k;
      const n = new Int32Array(2 * this.size);
      n.set(this.#node);
      this.#node = n;
    }
    const keys = this.#key;
    const nodes = this.#node;
    let i = this.size++;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (keys[up]! <= key) break;
      keys[i] = keys[up]!;
      nodes[i] = nodes[up]!;
      i = up;
    }
    keys[i] = key;
    nodes[i] = node;
  }

  /** This method removes the node with the smallest key, and gives it. */
  pop(): number {
    const keys = this.#key;
    const nodes = this.#node;
    const top = nodes[0]!;
    const n = --this.size;
    const key = keys[n]!;
    const node = nodes[n]!;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && keys[c + 1]! < keys[c]!) c++;
      if (keys[c]! >= key) break;
      keys[i] = keys[c]!;
      nodes[i] = nodes[c]!;
      i = c;
    }
    keys[i] = key;
    nodes[i] = node;
    return top;
  }
}

/** The largest number of landmarks. More landmarks open fewer nodes, but each opened node reads each active landmark. */
const LANDMARKS = 16;
/** A network gets one landmark for this number of searches. A landmark costs one search of the full network, so a few searches get none. */
const SEARCHES_PER_LANDMARK = 64;
/** A search reads only the landmarks with the best guide at its start, up to this number. */
const ACTIVE = 4;
/** The guide is smaller than its bound by this share of the size of the network. Thus a rounding error cannot make it too large. */
const SLACK = 1e-9;

/** The options of `PairSearch`. */
export interface PairSearchOptions {
  /** The number of searches that the caller starts. It sets the number of the landmarks. The default is 0: no landmark. */
  readonly searches?: number;
  /** The number of the landmarks, in place of the number that `searches` gives. */
  readonly landmarks?: number;
}

/**
 * The searches for the shortest distance between nodes of one network of straight links (A* with landmarks, Goldberg and Harrelson 2005).
 * The guide of a node is the larger of two bounds: the straight distance to the target, and the bound of the landmarks.
 * For a landmark, the triangle inequality gives the second bound: the difference of its distances to the node and to the target.
 *
 * Each distance is the least sum of the lengths of a way, added from the start on, to the last bit. It is the value of Dijkstra from the same start.
 * The guide stays below the true distance by more than the rounding error. Thus the search opens each node of the best way before the target.
 */
export class PairSearch {
  /** The number of nodes that the searches opened, without the searches of the landmarks. */
  opened = 0;
  readonly #x: Float64Array;
  readonly #y: Float64Array;
  /** The links of the node `v` are the places from `#head[v]` to `#head[v + 1]` of `#to` and `#len`. */
  readonly #head: Int32Array;
  readonly #to: Int32Array;
  readonly #len: Float64Array;
  /** The number of the part of the network of each node. Two nodes of different parts have no way between them. */
  readonly #part: Int32Array;
  readonly #landmarks: Float64Array[] = [];
  /** The part of the network with the landmarks. */
  #marked = -1;
  readonly #slack: number;
  readonly #d: Float64Array;
  readonly #guide: Float64Array;
  readonly #done: Uint8Array;
  readonly #heap = new NodeHeap();

  constructor(points: readonly Point[], links: readonly { readonly u: number; readonly v: number; readonly len: number }[], options: PairSearchOptions = {}) {
    const n = points.length;
    this.#x = Float64Array.from(points, (p) => p.x);
    this.#y = Float64Array.from(points, (p) => p.y);
    this.#head = new Int32Array(n + 1);
    for (const l of links) {
      this.#head[l.u + 1]!++;
      this.#head[l.v + 1]!++;
    }
    for (let v = 0; v < n; v++) this.#head[v + 1]! += this.#head[v]!;
    const at = this.#head.slice(0, n);
    this.#to = new Int32Array(2 * links.length);
    this.#len = new Float64Array(2 * links.length);
    for (const l of links) {
      this.#to[at[l.u]!] = l.v;
      this.#len[at[l.u]!++] = l.len;
      this.#to[at[l.v]!] = l.u;
      this.#len[at[l.v]!++] = l.len;
    }
    this.#d = new Float64Array(n);
    this.#guide = new Float64Array(n);
    this.#done = new Uint8Array(n);
    this.#part = new Int32Array(n).fill(-1);
    const largest = this.#parts();
    const count = options.landmarks ?? Math.min(LANDMARKS, Math.floor((options.searches ?? 0) / SEARCHES_PER_LANDMARK));
    if (n > 0) this.#mark(largest, count);
    let size = 0;
    for (const p of points) size = Math.max(size, Math.abs(p.x), Math.abs(p.y));
    for (const d of this.#landmarks) for (const v of d) if (v < Infinity) size = Math.max(size, v);
    this.#slack = SLACK * (1 + size);
  }

  /** This method gives each node the number of its part, and gives a node of the largest part. */
  #parts(): number {
    const part = this.#part;
    let [best, most] = [0, 0];
    for (let s = 0; s < part.length; s++) {
      if (part[s] !== -1) continue;
      const stack = [s];
      part[s] = s;
      let size = 0;
      while (stack.length > 0) {
        const u = stack.pop()!;
        size++;
        for (let i = this.#head[u]!; i < this.#head[u + 1]!; i++) {
          const v = this.#to[i]!;
          if (part[v] === -1) (part[v] = s), stack.push(v);
        }
      }
      if (size > most) [best, most] = [s, size];
    }
    return best;
  }

  /** This method makes the landmarks in the part of the node `seed`. Each landmark is the node that is the farthest from the landmarks before it. */
  #mark(seed: number, count: number): void {
    if (count <= 0) return;
    this.#marked = this.#part[seed]!;
    const near = this.#all(seed).slice();
    for (let k = 0; k < count; k++) {
      let far = -1;
      for (let v = 0; v < near.length; v++) if (near[v]! < Infinity && (far < 0 || near[v]! > near[far]!)) far = v;
      if (near[far] === 0) return;
      const d = this.#all(far).slice();
      this.#landmarks.push(d);
      if (k === 0) near.set(d);
      else for (let v = 0; v < near.length; v++) if (d[v]! < near[v]!) near[v] = d[v]!;
    }
  }

  /** This method gives the distance from `start` to each node (Dijkstra). The next search writes over the array. */
  #all(start: number): Float64Array {
    const d = this.#d.fill(Infinity);
    const heap = this.#heap;
    heap.size = 0;
    d[start] = 0;
    heap.push(0, start);
    const done = this.#done.fill(0);
    while (heap.size > 0) {
      const u = heap.pop();
      if (done[u] === 1) continue;
      done[u] = 1;
      for (let i = this.#head[u]!; i < this.#head[u + 1]!; i++) {
        const v = this.#to[i]!;
        const nd = d[u]! + this.#len[i]!;
        if (nd < d[v]!) (d[v] = nd), heap.push(nd, v);
      }
    }
    return d;
  }

  /** This method gives the bound of the landmark `d` for the distance from `v` to the nearest target. */
  #bound(d: Float64Array, v: number, targets: readonly number[]): number {
    let h = Infinity;
    for (const t of targets) h = Math.min(h, Math.abs(d[v]! - d[t]!));
    return h;
  }

  /**
   * This method gives the shortest distance from `start` to each node of `targets`, in the same order. The search stops when it has each target.
   * A target with no way from the start gets `Infinity`.
   */
  distances(start: number, targets: readonly number[]): number[] {
    const part = this.#part[start]!;
    const goals = [...new Set(targets)].filter((t) => this.#part[t] === part);
    const d = this.#d.fill(Infinity);
    d[start] = 0;
    if (goals.length > 0) this.#search(start, goals, part === this.#marked ? this.#landmarks : []);
    return targets.map((t) => d[t]!);
  }

  #search(start: number, goals: readonly number[], landmarks: readonly Float64Array[]): void {
    const [X, Y, d, head, to, len, heap] = [this.#x, this.#y, this.#d, this.#head, this.#to, this.#len, this.#heap];
    const active = landmarks.length <= ACTIVE ? landmarks : landmarks.map((m) => ({ m, h: this.#bound(m, start, goals) })).sort((a, b) => b.h - a.h).slice(0, ACTIVE).map((a) => a.m);
    const done = this.#done.fill(0);
    const guides = this.#guide.fill(-1);
    const guide = (v: number): number => {
      if (guides[v]! >= 0) return guides[v]!;
      let h = Infinity;
      for (const t of goals) {
        const dx = X[v]! - X[t]!;
        const dy = Y[v]! - Y[t]!;
        h = Math.min(h, Math.sqrt(dx * dx + dy * dy));
      }
      for (const m of active) h = Math.max(h, this.#bound(m, v, goals));
      return (guides[v] = Math.max(0, h - this.#slack));
    };
    const goal = new Set(goals);
    let left = goal.size;
    heap.size = 0;
    heap.push(guide(start), start);
    while (heap.size > 0 && left > 0) {
      const u = heap.pop();
      if (done[u] === 1) continue;
      done[u] = 1;
      this.opened++;
      if (goal.delete(u)) left--;
      const du = d[u]!;
      for (let i = head[u]!; i < head[u + 1]!; i++) {
        const v = to[i]!;
        const nd = du + len[i]!;
        if (nd < d[v]!) {
          d[v] = nd;
          // The slack can open a node before its best way. Then the node opens again.
          done[v] = 0;
          heap.push(nd + guide(v), v);
        }
      }
    }
  }
}

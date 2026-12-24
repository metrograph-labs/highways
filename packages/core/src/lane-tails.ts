// The common points of two routes past a place, without a walk. The lane order of `lane-order.ts` uses this module.
// The package index does not export this module.
import type { Point } from "./geom.ts";
import type { Route } from "./model.ts";

/** Two points nearer than this distance on each axis can be the same point of a run. The value is more than 2 times `SAME` of `lane-order.ts`. */
const NEAR = 2.5e-6;

/** The table keeps the names of each third level: the pieces of 1, 8, 64 and 512 points. So it needs a third of the memory, and `common` reads a level some times in a row. */
const KEPT = 3;

/**
 * The names of the pieces of the routes of one result, after Karp, Miller and Rosenberg.
 *
 * Each route is in the table two times: in its own way, and in reverse. Two pieces of `2 ** k` points get the same name on the level `k` only when they hold the same point objects.
 * Thus `common` reads some names of each level, and it does not walk the points that two routes share. A route on many runs gets its names one time.
 */
export class RouteTails {
  /** The first place of each route in its own way. One free place follows it, then the places of its reverse, then one more free place. A free place has no name. */
  readonly #start = new Map<Route, number>();
  /** The answer of `simple` for each route that a call asked for. */
  readonly #simple = new Map<Route, boolean>();
  readonly #routes: readonly Route[];
  /** The points of a route in reverse, for each route that a call asked for. */
  readonly #reverse = new Map<Route, readonly Point[]>();
  /** The names of each place on the levels 0, `KEPT`, 2 times `KEPT` and so on. The name 0 tells that the piece goes past the end of the route. */
  #names: readonly Int32Array[] | undefined;
  readonly #size: number;
  readonly #least: number;

  /** The first run with `least` lanes or more makes the names. On a board with small runs only, the walks cost less than the names. */
  constructor(routes: readonly Route[], least = 64) {
    this.#routes = routes;
    this.#least = least;
    let at = 0;
    for (const r of routes) {
      this.#start.set(r, at);
      at += 2 * (r.points.length + 1);
    }
    this.#size = at;
  }

  /** This method gives true when a run of `lanes` lanes reads the table. The names are there, or the run is large enough to pay for them. */
  pays(lanes: number): boolean {
    return lanes > 2 && (this.#names !== undefined || lanes >= this.#least);
  }

  /** This method gives true when the route is in the table and no two of its points are at one place. Such a route holds a run one time at most. */
  simple(route: Route): boolean {
    let simple = this.#simple.get(route);
    if (simple === undefined) this.#simple.set(route, (simple = this.#start.has(route) && !loops(route.points)));
    return simple;
  }

  /** This method gives the place of the point `i` of a route in the table. With `reversed`, `i` is an index in the reverse of the route. */
  place(route: Route, i: number, reversed: boolean): number {
    return this.#start.get(route)! + (reversed ? route.points.length + 1 : 0) + i;
  }

  /** This method gives the points of a route in reverse. Each run of the route gets the same list. */
  reverse(route: Route): readonly Point[] {
    let points = this.#reverse.get(route);
    if (points === undefined) this.#reverse.set(route, (points = [...route.points].reverse()));
    return points;
  }

  /** This method gives the number of points that are the same objects from the places `a` and `b` on. The count stops at the end of a route. */
  common(a: number, b: number): number {
    const names = (this.#names ??= this.#name());
    let n = 0;
    for (let k = names.length - 1; k >= 0; k--) {
      const level = names[k]!;
      const step = 2 ** (k * KEPT);
      // The free place after each route has the name 0, so the loop stops at the end of a route.
      for (let x = level[a + n]!; x !== 0 && x === level[b + n]; x = level[a + n]!) n += step;
    }
    return n;
  }

  /** This method makes the names of the kept levels. The first call of `common` starts it. */
  #name(): Int32Array[] {
    const longest = this.#routes.reduce((most, r) => Math.max(most, r.points.length), 1);
    // The names of one level. Each level writes over the level before, and a kept level is a copy.
    const names = new Int32Array(this.#size);
    const ids = new Map<Point, number>();
    let at = 0;
    for (const { points } of this.#routes) {
      const last = at + 2 * points.length;
      points.forEach((p, i) => {
        let id = ids.get(p);
        if (id === undefined) ids.set(p, (id = ids.size + 1));
        names[at + i] = id;
        names[last - i] = id;
      });
      at = last + 2;
    }
    const kept = [names.slice()];
    for (let k = 1; 2 ** k <= longest; k++) {
      const half = 2 ** (k - 1);
      const pairs = new PairNames();
      let from = 0;
      for (const { points } of this.#routes) {
        for (const start of [from, from + points.length + 1]) {
          const end = start + points.length;
          // Two pieces get one name when their two halves have the same names. The places after `i` still have the names of the level before.
          for (let i = start; i < end; i++) names[i] = i + 2 * half <= end ? pairs.name(names[i]!, names[i + half]!) : 0;
        }
        from += 2 * (points.length + 1);
      }
      if (k % KEPT === 0) kept.push(names.slice());
    }
    return kept;
  }
}

/**
 * The names of pairs of numbers: 1 for the first pair, 2 for the second pair and so on. It is an open hash table that grows with the count of the pairs.
 * A `Map` with one number for each pair makes a number object for each key, because the keys are too large for small integers.
 */
class PairNames {
  /** The cells: the first number, the second number and the name of a pair. The name 0 tells that a cell is free. */
  #cells = new Int32Array(3 * 2 ** 10);
  #bits = 10;
  #count = 0;

  /** This method gives the name of a pair. A new pair gets the next name. */
  name(head: number, tail: number): number {
    const c = this.#cell(head, tail);
    const known = this.#cells[c + 2]!;
    if (known !== 0) return known;
    this.#cells.set([head, tail, ++this.#count], c);
    if (this.#count * 2 > 2 ** this.#bits) this.#grow();
    return this.#count;
  }

  /** This method gives the start of the cell of a pair, or of the free cell for it. */
  #cell(head: number, tail: number): number {
    const cells = this.#cells;
    let c = 3 * (Math.imul(Math.imul(head, 0x9e3779b1) ^ tail, 0x85ebca6b) >>> (32 - this.#bits));
    while (cells[c + 2] !== 0 && (cells[c] !== head || cells[c + 1] !== tail)) c = (c + 3) % cells.length;
    return c;
  }

  /** This method moves the pairs to a table of two times the size. */
  #grow(): void {
    const old = this.#cells;
    this.#cells = new Int32Array(3 * 2 ** ++this.#bits);
    for (let c = 0; c < old.length; c += 3) if (old[c + 2] !== 0) this.#cells.set(old.subarray(c, c + 3), this.#cell(old[c]!, old[c + 1]!));
  }
}

/** This function gives true when two points of a route are at one place. */
function loops(p: readonly Point[]): boolean {
  for (let i = 1; i < p.length; i++) for (let j = 0; j < i; j++) if (Math.abs(p[i]!.x - p[j]!.x) <= NEAR && Math.abs(p[i]!.y - p[j]!.y) <= NEAR) return true;
  return false;
}

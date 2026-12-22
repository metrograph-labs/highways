// The common points of two routes past a place, without a walk. The lane order of `lane-order.ts` uses this module.
// The package index does not export this module.
import type { Point } from "./geom.ts";
import type { Route } from "./model.ts";

/** Two points nearer than this distance on each axis can be the same point of a run. The value is more than 2 times `SAME` of `lane-order.ts`. */
const NEAR = 2.5e-6;

/**
 * The names of the pieces of the routes of one result, after Karp, Miller and Rosenberg.
 *
 * Each route is in the table two times: in its own way, and in reverse. Two pieces of `2 ** k` points get the same name on the level `k` only when they hold the same point objects.
 * Thus `common` reads one name of each level, and it does not walk the points that two routes share. A route on many runs gets its names one time.
 */
export class RouteTails {
  /** The first place of each route in its own way. One free place follows it, then the places of its reverse, then one more free place. A free place has no name. */
  readonly #start = new Map<Route, number>();
  /** The answer of `simple` for each route that a call asked for. */
  readonly #simple = new Map<Route, boolean>();
  readonly #routes: readonly Route[];
  /** The points of a route in reverse, for each route that a call asked for. */
  readonly #reverse = new Map<Route, readonly Point[]>();
  /** The names of each place: `#levels` names in a row, one for each level. The name 0 tells that the piece goes past the end of the route. */
  #names: Int32Array | undefined;
  #levels = 1;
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
    const levels = this.#levels;
    let n = 0;
    for (let k = levels - 1; k >= 0; k--) {
      const x = names[(a + n) * levels + k]!;
      if (x !== 0 && x === names[(b + n) * levels + k]) n += 2 ** k;
    }
    return n;
  }

  /** This method makes the names of each level. The first call of `common` starts it. */
  #name(): Int32Array {
    const longest = this.#routes.reduce((most, r) => Math.max(most, r.points.length), 1);
    const levels = (this.#levels = Math.floor(Math.log2(longest)) + 1);
    const names = new Int32Array(this.#size * levels);
    const ids = new Map<Point, number>();
    let at = 0;
    for (const { points } of this.#routes) {
      const last = at + 2 * points.length;
      points.forEach((p, i) => {
        let id = ids.get(p);
        if (id === undefined) ids.set(p, (id = ids.size + 1));
        names[(at + i) * levels] = id;
        names[(last - i) * levels] = id;
      });
      at = last + 2;
    }
    for (let k = 1; k < levels; k++) {
      const half = 2 ** (k - 1);
      // Two pieces get one name when their two halves have the same names.
      const pairs = new Map<number, number>();
      let from = 0;
      for (const { points } of this.#routes) {
        for (const start of [from, from + points.length + 1]) {
          for (let i = start; i + 2 * half <= start + points.length; i++) {
            const key = names[i * levels + k - 1]! * this.#size + names[(i + half) * levels + k - 1]!;
            let name = pairs.get(key);
            if (name === undefined) pairs.set(key, (name = pairs.size + 1));
            names[i * levels + k] = name;
          }
        }
        from += 2 * (points.length + 1);
      }
    }
    return names;
  }
}

/** This function gives true when two points of a route are at one place. */
function loops(p: readonly Point[]): boolean {
  for (let i = 1; i < p.length; i++) for (let j = 0; j < i; j++) if (Math.abs(p[i]!.x - p[j]!.x) <= NEAR && Math.abs(p[i]!.y - p[j]!.y) <= NEAR) return true;
  return false;
}

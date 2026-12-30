/**
 * The highway strategy `soap-film` (NAT-025): the shortest tree of a fan around the boxes, as a soap film between pins.
 * Three films meet at 120 degrees. A film that touches a box turns at its corner.
 */
import { dist, type Point } from "../../geom.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { diamondAngle } from "../bronchial/index.ts";
import { fanPlan, type FanOptions, type SourceFan } from "../fan-plan.ts";
import { junctionPoint } from "../fan-tree.ts";
import type { HighwayInput, HighwayPlan } from "../model.ts";

/** The options of the highway strategy `soap-film` (NAT-025). */
export interface SoapFilmOptions extends FanOptions {
  /** The largest number of passes that make the film shorter, from 0 to 50. With 0, the tree has the shortest ways and no junction outside a corner or a goal. The default is 20. */
  readonly passes: number;
}

/** The default options of the strategy `soap-film`. */
export const SOAP_FILM_DEFAULTS: Readonly<SoapFilmOptions> = Object.freeze({ passes: 20, detour: 1.5, minSize: 2 });

/** The declarations of the options of the highway strategy `soap-film` (NAT-025). */
export const SOAP_FILM_SCHEMA: OptionSchema<SoapFilmOptions> = {
  passes: { type: "integer", min: 0, max: 50, step: 1, default: 20, describe: "The largest number of passes that make the film shorter." },
  detour: { type: "number", min: 1.1, max: 3, step: 0.1, default: 1.5, describe: "An edge rides the tree only when its path in the tree is this many times its first route or less." },
  minSize: { type: "integer", min: 2, max: 10, step: 1, default: 2, describe: "A stretch of a tree with fewer edges is not a highway." },
};

/** A move of the film stays only when it saves more than this length. */
const LEAST_SAVING = 1e-6;

/** The number of points of the tree that a new goal tries as its joint, the nearest first. */
const TRIES = 3;

/** The film of one fan: its points and the neighbours of each point. The first points are the pins: the root, then each goal. */
export interface Film {
  readonly points: readonly Point[];
  readonly near: readonly ReadonlySet<number>[];
}

/** The film while it moves. */
class Soap {
  readonly points: Point[];
  readonly near: Set<number>[];
  readonly #pins: number;
  readonly #clear: (a: Point, b: Point) => boolean;
  readonly #free: (p: Point) => boolean;

  constructor(pins: readonly Point[], clear: (a: Point, b: Point) => boolean, free: (p: Point) => boolean) {
    this.points = [...pins];
    this.near = pins.map(() => new Set());
    this.#pins = pins.length;
    this.#clear = clear;
    this.#free = free;
  }

  join(a: number, b: number): void {
    this.near[a]!.add(b);
    this.near[b]!.add(a);
  }

  cut(a: number, b: number): void {
    this.near[a]!.delete(b);
    this.near[b]!.delete(a);
  }

  add(p: Point): number {
    this.near.push(new Set());
    return this.points.push(p) - 1;
  }

  /** This method takes out a free point with two links when its neighbours see each other. A loose end that is no goal goes away too. */
  #straighten(): boolean {
    let moved = false;
    for (let v = this.#pins; v < this.points.length; v++) {
      const [a, b, c] = this.near[v]!;
      if (a === undefined || c !== undefined) continue;
      if (b === undefined) {
        this.cut(v, a);
        moved = true;
        continue;
      }
      if (!this.#clear(this.points[a]!, this.points[b]!)) continue;
      this.cut(v, a);
      this.cut(v, b);
      this.join(a, b);
      moved = true;
    }
    return moved;
  }

  /** This method splits the narrow angles: two links of a point that meet under 120 degrees share a new link to a new point. */
  #split(): boolean {
    let moved = false;
    for (let v = 0; v < this.points.length; v++) {
      for (;;) {
        const at = this.points[v]!;
        // Only two links next to each other around the point have the narrowest angle, so the other pairs have no test.
        const angle = (i: number): number => diamondAngle(this.points[i]!.x - at.x, this.points[i]!.y - at.y);
        const list = [...this.near[v]!].sort((a, b) => angle(a) - angle(b) || a - b);
        let best: { a: number; b: number; p: Point; saving: number } | undefined;
        for (let i = list.length > 2 ? 0 : 1; i < list.length; i++) {
          const [a, b] = [list[(i || list.length) - 1]!, list[i]!];
          const [pa, pb] = [this.points[a]!, this.points[b]!];
          const p = junctionPoint([at, pa, pb], [1, 1, 1]);
          const saving = dist(at, pa) + dist(at, pb) - dist(at, p) - dist(p, pa) - dist(p, pb);
          if (saving <= Math.max(LEAST_SAVING, best?.saving ?? 0)) continue;
          // The best place of the joint can be an end of a link. Then the link of the other end moves there, and no new point comes.
          if (this.#free(p) && this.#clear(at, p) && this.#clear(p, pa) && this.#clear(p, pb)) best = { a, b, p, saving };
        }
        if (best === undefined) break;
        const { a, b, p } = best;
        this.cut(v, a);
        this.cut(v, b);
        const end = p === this.points[a] ? a : p === this.points[b] ? b : this.add(p);
        this.join(v, end);
        if (end !== a) this.join(end, a);
        if (end !== b) this.join(end, b);
        moved = true;
      }
    }
    return moved;
  }

  /** This method moves each free joint of three links to the point where its three pulls balance. */
  #slide(): boolean {
    let moved = false;
    for (let v = this.#pins; v < this.points.length; v++) {
      const list = [...this.near[v]!].map((i) => this.points[i]!);
      if (list.length !== 3) continue;
      const p = junctionPoint(list, [1, 1, 1]);
      const sum = (q: Point): number => list.reduce((s, r) => s + dist(q, r), 0);
      if (sum(this.points[v]!) - sum(p) <= LEAST_SAVING || !this.#free(p) || !list.every((q) => this.#clear(p, q))) continue;
      this.points[v] = p;
      moved = true;
    }
    return moved;
  }

  /** This method makes the film shorter, pass by pass, until no move saves length. */
  settle(passes: number): void {
    for (let pass = 0; pass < passes; pass++) {
      const split = this.#split();
      const slide = this.#slide();
      const straight = this.#straighten();
      if (!split && !slide && !straight) return;
    }
  }
}

/** This function gives the length of a film. */
export function filmLength(film: Film): number {
  let sum = 0;
  film.near.forEach((list, a) => {
    for (const b of list) if (a < b) sum += dist(film.points[a]!, film.points[b]!);
  });
  return sum;
}

/**
 * This function gives the film of a fan (NAT-025). The goals join the tree one by one, the nearest first, each one along its shortest way (Takahashi and Matsuyama, 1980).
 * Then the film settles. Two links under 120 degrees get a joint, a joint moves to its balance, and a turn that no box needs goes away.
 * Each move makes the film shorter and keeps its links outside the boxes. So the film ends at a short tree, and not always at the shortest one.
 * A goal with no way to the tree has no link.
 */
export function soapFilm(fan: SourceFan, passes: number): Film {
  const { corners, obstacles, margin } = fan.finder;
  const clear = (a: Point, b: Point): boolean => obstacles.clearPath([a, b], margin / 2);
  const film = new Soap([fan.root, ...fan.goals], clear, (p) => !obstacles.inside(p, margin / 2));
  const inTree = [0];
  const left = new Set(fan.goals.map((_, k) => k + 1));
  // The distance from each goal to the tree in a straight line, so each new point of the tree has one test for each goal.
  const gap = film.points.map((p) => dist(p, fan.root));
  while (left.size > 0) {
    let next = -1;
    for (const g of left) if (next < 0 || gap[g]! < gap[next]!) next = g;
    left.delete(next);
    const goal = film.points[next]!;
    const tries = inTree.toSorted((a, b) => dist(film.points[a]!, goal) - dist(film.points[b]!, goal) || a - b).slice(0, TRIES);
    let best: { from: number; way: readonly Point[]; length: number } | undefined;
    for (const from of tries) {
      const start = film.points[from]!;
      if (best !== undefined && dist(start, goal) >= best.length) continue;
      const found = clear(start, goal) ? [start, goal] : corners.path(start, goal);
      if (found === undefined) continue;
      const way = corners.pull(found);
      const length = way.slice(1).reduce((s, p, i) => s + dist(way[i]!, p), 0);
      if (best === undefined || length < best.length) best = { from, way, length };
    }
    if (best === undefined) continue;
    let at = best.from;
    const fresh: number[] = [];
    for (const p of best.way.slice(1, -1)) {
      const i = film.add(p);
      film.join(at, i);
      fresh.push(i);
      at = i;
    }
    film.join(at, next);
    fresh.push(next);
    for (const i of fresh) {
      inTree.push(i);
      for (const g of left) gap[g] = Math.min(gap[g]!, dist(film.points[i]!, film.points[g]!));
    }
  }
  film.settle(passes);
  return film;
}

/** This function gives the path from the root to each goal along the film. A goal with no link gives `undefined`. */
export function filmPaths(film: Film, goals: number): (Point[] | undefined)[] {
  const before = new Map<number, number>([[0, -1]]);
  const order = [0];
  for (const v of order)
    for (const w of film.near[v]!) {
      if (before.has(w)) continue;
      before.set(w, v);
      order.push(w);
    }
  return Array.from({ length: goals }, (_, k) => {
    if (!before.has(k + 1)) return undefined;
    const path: Point[] = [];
    for (let v = k + 1; v >= 0; v = before.get(v)!) path.push(film.points[v]!);
    return path.reverse();
  });
}

/** This function gives the highways of the soap films (NAT-025), with one film for each source node. */
export function soapFilmPlan(input: HighwayInput, o: Readonly<SoapFilmOptions>): HighwayPlan {
  return fanPlan(input, o, (fan) => filmPaths(soapFilm(fan, Math.max(0, Math.floor(o.passes))), fan.goals.length));
}

/**
 * The highway strategy `soap-film` (NAT-025). It is not a built-in strategy, so no default and no page offers it.
 * A screen module or a consumer adds it to a registry.
 */
export const soapFilmStrategy: Strategy<"highway", SoapFilmOptions> = defineStrategy({
  step: "highway",
  name: "soap-film",
  describe: "Soap film trees (NAT-025). The edges of a node ride a short tree around the boxes, where three ways meet at 120 degrees.",
  defaults: { ...SOAP_FILM_DEFAULTS },
  schema: SOAP_FILM_SCHEMA,
  maxNodes: 10_000,
  run: soapFilmPlan,
});

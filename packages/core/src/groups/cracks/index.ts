/**
 * The grouping rule `cracks` (NAT-029): each split follows a crack through the gaps between the boxes, as a crack in dry mud. The crack can bend, so it goes around a group that a straight line cuts.
 */
import { boardUnit } from "../../bench/measures/routes.ts";
import { center, type Point } from "../../geom.ts";
import type { Graph, Node } from "../../model.ts";
import type { Section } from "../../sections.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { coord, growSections, nodeBounds, sides, sortOn, twoSteps, type SplitPart } from "../kd/index.ts";

/** The options of the grouping rule `cracks`. */
export interface CrackOptions {
  /** A section with more nodes splits. The default is 8. */
  readonly cap: number;
  /** The tree stops at this depth. The default is 16. */
  readonly maxDepth: number;
  /** The number of children of a section: 2 or 4. With 4, a section splits two times on one level. The default is 4. */
  readonly fanout: number;
  /** The smallest share of the nodes in each part of a split. The default is 0.25. */
  readonly balance: number;
  /** The cost of a side step of one board unit, in cut edges. A large value gives a straight crack. The default is 0.5. */
  readonly lambda: number;
  /** The most side steps of one crack. With 0, each crack is a straight line. The default is 4. */
  readonly turns: number;
}

/** The default options of the grouping rule `cracks`. */
export const CRACK_DEFAULTS: Readonly<CrackOptions> = Object.freeze({ cap: 8, maxDepth: 16, fanout: 4, balance: 0.25, lambda: 0.5, turns: 4 });

/** The declarations of the options of the grouping rule `cracks` (NAT-029). */
export const CRACK_SCHEMA: OptionSchema<CrackOptions> = {
  cap: { type: "integer", min: 1, max: 64, step: 1, marks: [4, 8, 16, 32], default: 8, describe: "The section limit. A section with more nodes splits." },
  maxDepth: { type: "integer", min: 1, max: 32, step: 1, default: 16, describe: "The tree stops at this depth." },
  fanout: { type: "integer", min: 2, max: 4, step: 2, default: 4, describe: "The number of children of a section." },
  balance: { type: "number", min: 0.1, max: 0.5, step: 0.05, marks: [0.1, 0.25, 0.4], default: 0.25, describe: "The smallest share of the nodes in each part of a split." },
  lambda: { type: "number", min: 0, max: 2, step: 0.25, marks: [0, 0.5, 1, 2], default: 0.5, describe: "The cost of a side step of one board unit, in cut edges." },
  turns: { type: "integer", min: 0, max: 8, step: 1, marks: [0, 2, 4, 8], default: 4, describe: "The most side steps of one crack. With 0, each crack is a straight line." },
};

/** The most places of a crack on the long side of a section. */
const PLACES = 64;
/** The most bands of a section. A crack has one place in each band. */
const BANDS = 24;
/** The cost of a crack through a box, in cut edges. A crack goes through a box only when no way of the grid is clear. */
const BOX_COST = 1000;
/** The cost of an uneven split, in cut edges. It is small, so it decides only between two equal cracks. */
const EVEN = 1e-6;

/** This function gives `most` values of the list or fewer, at even steps. */
const thin = (list: readonly number[], most: number): number[] => (list.length <= most ? [...list] : Array.from({ length: most }, (_, k) => list[Math.round((k * (list.length - 1)) / (most - 1))]!));

/** This function gives the number of values of the sorted list that are smaller than `v`. */
function below(list: readonly number[], v: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (list[m]! < v) lo = m + 1;
    else hi = m;
  }
  return lo;
}

/** A crack: the borders between its bands, and its place in each band. */
export interface Crack {
  /** The borders on the short side of the section, sorted. There is one band more than borders. */
  readonly borders: readonly number[];
  /** The place of the crack in each band, on the long side of the section. */
  readonly places: readonly number[];
}

/** This function tells if a point is on the low side of the crack. */
export const beforeCrack = (crack: Crack, p: Point, axis: 0 | 1): boolean => coord(p, axis) < crack.places[below(crack.borders, coord(p, axis === 0 ? 1 : 0))]!;

/**
 * This function gives the cheapest crack through the nodes of the list, across the axis `axis`. The result is `undefined` when no place keeps the balance.
 * The crack has one place in each band. A place is between two centers or on a side of a box.
 * In each band, a place leaves the share `balance` of the nodes on each of its two sides.
 * The cost counts the straight edge lines that the crack crosses, and `lambda` for each unit of a side step. A dynamic program over the bands gives the least cost.
 */
export function cheapestCrack(nodes: readonly Node[], list: readonly number[], pairs: readonly (readonly [number, number])[], axis: 0 | 1, unit: number, o: Pick<CrackOptions, "balance" | "lambda" | "turns">): Crack | undefined {
  const other = axis === 0 ? 1 : 0;
  const centers = new Map(list.map((i) => [i, center(nodes[i]!.box)]));
  const at = (i: number, a: 0 | 1): number => coord(centers.get(i)!, a);
  const ends = (i: number, a: 0 | 1): readonly [number, number] => {
    const { x, y, w, h } = nodes[i]!.box;
    return a === 0 ? [x, x + w] : [y, y + h];
  };
  const between = (a: 0 | 1): number[] => {
    const order = list.map((i) => at(i, a)).sort((p, q) => p - q);
    return order.slice(1).flatMap((v, t) => (v > order[t]! ? [(order[t]! + v) / 2] : []));
  };
  const sorted = list.map((i) => at(i, axis)).sort((p, q) => p - q);
  const least = Math.max(1, Math.ceil(o.balance * list.length - 1e-9));
  // The sides of the boxes are places too: in rows with an offset, no middle of two centers is in a gap.
  const all = [...new Set([...between(axis), ...list.flatMap((i) => ends(i, axis))])].sort((p, q) => p - q);
  const places = thin(
    all.filter((p) => below(sorted, p) >= least && list.length - below(sorted, p) >= least),
    PLACES,
  );
  if (places.length === 0) return undefined;
  const borders = thin(between(other), BANDS - 1);
  const [P, B] = [places.length, borders.length + 1];
  // The cost of each place in each band, and the cost of each step between two next places on each border.
  const stay = new Float64Array(P * B);
  const step = new Float64Array(P * B);
  places.forEach((p, k) => {
    const uneven = EVEN * Math.abs(below(sorted, p) / list.length - 0.5);
    for (let b = 0; b < B; b++) {
      stay[b * P + k] = uneven;
      if (k > 0) step[b * P + k] = (o.lambda * (p - places[k - 1]!)) / unit;
    }
  });
  for (const [i, j] of pairs) {
    const [u0, v0, u1, v1] = [at(i, axis), at(i, other), at(j, axis), at(j, other)];
    for (let k = below(places, Math.min(u0, u1)); k < P && places[k]! < Math.max(u0, u1); k++) stay[below(borders, v0 + ((v1 - v0) * (places[k]! - u0)) / (u1 - u0)) * P + k]!++;
    for (let b = below(borders, Math.min(v0, v1)); b < B - 1 && borders[b]! < Math.max(v0, v1); b++) {
      const k = below(places, u0 + ((u1 - u0) * (borders[b]! - v0)) / (v1 - v0));
      if (k > 0 && k < P) step[b * P + k]!++;
    }
  }
  for (const i of list) {
    const [[u0, u1], [v0, v1]] = [ends(i, axis), ends(i, other)];
    for (let b = below(borders, v0); b < B && (b === 0 || borders[b - 1]! < v1); b++) {
      for (let k = below(places, u0); k < P && places[k]! < u1; k++) if (places[k]! > u0) stay[b * P + k]! += BOX_COST;
      if (b < B - 1 && borders[b]! > v0 && borders[b]! < v1) for (let k = Math.max(1, below(places, u0)); k < P && places[k - 1]! < u1; k++) step[b * P + k]! += BOX_COST;
    }
  }
  // The state is the place and the number of side steps. `from` keeps the place in the band before.
  const T = Math.max(0, Math.floor(o.turns)) + 1;
  let best = new Float64Array(P * T).fill(Infinity);
  for (let k = 0; k < P; k++) best[k * T] = stay[k]!;
  const from: Int32Array[] = [];
  for (let b = 1; b < B; b++) {
    const next = new Float64Array(P * T).fill(Infinity);
    const back = new Int32Array(P * T).fill(-1);
    const offer = (k: number, t: number, cost: number, source: number): void => {
      if (cost >= next[k * T + t]!) return;
      next[k * T + t] = cost;
      back[k * T + t] = source;
    };
    for (let k = 0; k < P; k++)
      for (let t = 0; t < T; t++) {
        const cost = best[k * T + t]!;
        if (cost === Infinity) continue;
        offer(k, t, cost + stay[b * P + k]!, k);
        if (t + 1 === T) continue;
        for (let j = k + 1, way = cost; j < P; j++) offer(j, t + 1, (way += step[(b - 1) * P + j]!) + stay[b * P + j]!, k);
        for (let j = k - 1, way = cost; j >= 0; j--) offer(j, t + 1, (way += step[(b - 1) * P + j + 1]!) + stay[b * P + j]!, k);
      }
    best = next;
    from.push(back);
  }
  let end = 0;
  for (let s = 1; s < best.length; s++) if (best[s]! < best[end]!) end = s;
  let [k, t] = [Math.floor(end / T), end % T];
  const out = [places[k]!];
  for (let b = B - 2; b >= 0; b--) {
    const source = from[b]![k * T + t]!;
    if (source !== k) t--;
    k = source;
    out.push(places[k]!);
  }
  return { borders, places: out.reverse() };
}

/**
 * This function gives the tree of sections of the grouping rule `cracks`. A section with more than `cap` nodes splits along its cheapest crack (`cheapestCrack`), across its longer side.
 * When no crack keeps the balance on this side, it tries the other side. When no crack of the two sides keeps it, the order of the centers splits in half.
 * The cell of a section is the bounding box of its nodes. Two cells can overlap where the crack bends.
 */
export function crackGroups(graph: Graph, options: Partial<CrackOptions> = {}): Section {
  const o = { ...CRACK_DEFAULTS, ...options };
  const { nodes } = graph;
  const unit = boardUnit(graph);
  const centers = nodes.map((n) => center(n.box));
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const edges = graph.edges.flatMap((e): [number, number][] => {
    const [i, j] = [index.get(e.source.node), index.get(e.target.node)];
    return i === undefined || j === undefined || i === j ? [] : [[i, j]];
  });
  const split = (list: readonly number[]): readonly SplitPart[] => {
    const cell = nodeBounds(list.map((i) => nodes[i]!));
    const inside = new Set(list);
    const pairs = edges.filter(([i, j]) => inside.has(i) && inside.has(j));
    const long: 0 | 1 = cell.w >= cell.h ? 0 : 1;
    const part = (parts: readonly (readonly number[])[]): SplitPart[] => parts.map((p, digit) => ({ digit, cell: nodeBounds(p.map((i) => nodes[i]!)), list: p }));
    for (const axis of [long, long === 0 ? 1 : 0] as const) {
      const crack = cheapestCrack(nodes, list, pairs, axis, unit, o);
      if (crack) return part(sides(list, (i) => beforeCrack(crack, centers[i]!, axis)));
    }
    const low = new Set(sortOn(list, centers, long).slice(0, list.length >> 1));
    return part(sides(list, (i) => low.has(i)));
  };
  return growSections(nodes, o.cap, o.maxDepth, twoSteps(split, o.fanout));
}

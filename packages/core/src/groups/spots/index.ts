/**
 * The grouping rule `spots` (NAT-040): hubs at the spots of a reaction-diffusion pattern, after the model of Gierer and Meinhardt (1972).
 * An activator with a short range and an inhibitor with a long range make spots at an even spacing. Each node goes to the nearest spot.
 */
import { center, type Box, type Point } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { equalRuns } from "../foam/index.ts";
import { growSections, nodeBounds } from "../kd/index.ts";

/** The options of the grouping rule `spots`. */
export interface SpotOptions {
  /** A section with more nodes splits. The default is 8. */
  readonly cap: number;
  /** The tree stops at this depth. The default is 16. */
  readonly maxDepth: number;
  /** The spread of the inhibitor against that of the activator. A larger ratio gives fewer spots. The default is 40. */
  readonly ratio: number;
  /** The number of steps of the reaction in each section. The default is 150. */
  readonly steps: number;
}

/** The default options of the grouping rule `spots`. */
export const SPOT_DEFAULTS: Readonly<SpotOptions> = Object.freeze({ cap: 8, maxDepth: 16, ratio: 40, steps: 150 });

/** The declarations of the options of the grouping rule `spots` (NAT-040). */
export const SPOT_SCHEMA: OptionSchema<SpotOptions> = {
  cap: { type: "integer", min: 1, max: 64, step: 1, marks: [4, 8, 16, 32], default: 8, describe: "The section limit. A section with more nodes splits." },
  maxDepth: { type: "integer", min: 1, max: 32, step: 1, default: 16, describe: "The tree stops at this depth." },
  ratio: { type: "number", min: 10, max: 100, step: 5, marks: [10, 40, 100], default: 40, describe: "The spread of the inhibitor against that of the activator. A larger ratio gives fewer spots." },
  steps: { type: "integer", min: 20, max: 500, step: 10, marks: [50, 150, 500], default: 150, describe: "The number of steps of the reaction in each section." },
};

/** The number of cells on the longer side of the grid of a section. The range of a spot is a count of cells, so a small section gets a small spacing. */
const SIDE = 32;
/** The time of one step. */
const DT = 0.5;
/** The spread of the activator, in cells squared for each unit of time. */
const SPREAD = 0.5;
/** The decay of the inhibitor against that of the activator. It is more than 1, so the reaction does not swing. */
const DECAY = 1.5;
/** The spread of the density before the reaction, in cells squared. Without it, each node on a wide board is a spot of its own. */
const SOFT = 4;
/** The most spots of one section, the strongest first. The id of a section has one digit for each depth. */
const MOST = 8;
/** The share of the node density that feeds the activator at each unit of time. */
const FEED = 0.05;

/** A grid of values, row by row. */
export interface SpotGrid {
  readonly w: number;
  readonly h: number;
  readonly v: Float64Array;
}

/** The elimination of one line: the values `c` of the elimination of Thomas, and one divided by each pivot. */
interface Elimination {
  readonly c: Float64Array;
  readonly inv: Float64Array;
}

/** This function gives the elimination of a line of `n` cells for the spread `k`. The first and the last cell have one neighbour only. */
function eliminate(n: number, k: number): Elimination {
  const c = new Float64Array(n);
  const inv = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const ends = (i > 0 ? 1 : 0) + (i < n - 1 ? 1 : 0);
    inv[i] = 1 / (1 + ends * k + (i > 0 ? k * c[i - 1]! : 0));
    c[i] = -k * inv[i]!;
  }
  return { c, inv };
}

/**
 * This function gives the spread of a grid of `w` by `h` cells: one implicit step in x and one in y. Nothing goes through the border, so the sum of the values stays.
 * The step solves `(1 + 2 k) u[i] - k u[i - 1] - k u[i + 1] = v[i]` for each line. It is stable for each `k`. The spread changes the list that it gets.
 */
export function gridSpread(w: number, h: number, k: number): (v: Float64Array) => Float64Array {
  const [row, column] = [eliminate(w, k), eliminate(h, k)];
  const line = (v: Float64Array, { c, inv }: Elimination, from: number, step: number, n: number): void => {
    let before = 0;
    for (let i = 0, j = from; i < n; i++, j += step) v[j] = before = (v[j]! + k * before) * inv[i]!;
    for (let i = n - 2, j = from + i * step; i >= 0; i--, j -= step) v[j] = before = v[j]! - c[i]! * before;
  };
  return (v) => {
    for (let y = 0; y < h; y++) line(v, row, y * w, 1, w);
    for (let x = 0; x < w; x++) line(v, column, x, w, h);
    return v;
  };
}

/**
 * This function runs the reaction from the density `s` and gives the activator:
 * `da/dt = a² / b - a + SPREAD lap(a) + FEED s` and `db/dt = a² - DECAY b + ratio SPREAD lap(b)`, with the inhibitor `b`.
 */
export function spotActivator(s: SpotGrid, ratio: number, steps: number): Float64Array {
  const { w, h } = s;
  const a = Float64Array.from(s.v, (x) => x + 0.01);
  const b = Float64Array.from(a, (x) => (x * x) / DECAY + 0.01);
  const [spreadA, spreadB] = [gridSpread(w, h, DT * SPREAD), gridSpread(w, h, DT * SPREAD * ratio)];
  for (let t = 0; t < steps; t++) {
    for (let i = 0; i < a.length; i++) {
      const made = a[i]! * a[i]!;
      // The decay is implicit, so the values stay positive.
      a[i] = (a[i]! + DT * (made / b[i]! + FEED * s.v[i]!)) / (1 + DT);
      b[i] = (b[i]! + DT * made) / (1 + DT * DECAY);
    }
    spreadA(a);
    spreadB(b);
  }
  return a;
}

/**
 * This function gives the spots of a list of points in a box, in the order of the rows. The spots are the `MOST` strongest local maxima of the activator over its mean.
 * The density counts each point in its cell.
 */
export function spotsOf(points: readonly Point[], box: Box, ratio: number, steps: number): Point[] {
  const cell = Math.max(box.w, box.h) / SIDE;
  if (!(cell > 0)) return [];
  const [w, h] = [Math.max(1, Math.ceil(box.w / cell - 1e-9)), Math.max(1, Math.ceil(box.h / cell - 1e-9))];
  const at = (v: number, from: number, n: number): number => Math.min(n - 1, Math.max(0, Math.floor((v - from) / cell)));
  const s = new Float64Array(w * h);
  // The mean density is 1 for each count of points.
  for (const p of points) s[at(p.y, box.y, h) * w + at(p.x, box.x, w)]! += s.length / points.length;
  const a = spotActivator({ w, h, v: gridSpread(w, h, SOFT)(s) }, ratio, steps);
  const mean = a.reduce((x, y) => x + y, 0) / a.length;
  const out: number[] = [];
  a.forEach((v, i) => {
    if (v <= mean) return;
    const [x, y] = [i % w, Math.floor(i / w)];
    for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++)
      for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
        const j = ny * w + nx;
        // Of two equal cells, the first one is the spot.
        if (a[j]! > v || (a[j] === v && j < i)) return;
      }
    out.push(i);
  });
  return out
    .sort((i, j) => a[j]! - a[i]! || i - j)
    .slice(0, MOST)
    .sort((i, j) => i - j)
    .map((i) => ({ x: box.x + ((i % w) + 0.5) * cell, y: box.y + (Math.floor(i / w) + 0.5) * cell }));
}

/**
 * This function gives the tree of sections of the grouping rule `spots`. Each section with more than `cap` nodes runs the reaction on its own box.
 * Each of its nodes goes to the nearest spot, and the spot is the hub of the new section. A smaller section has smaller cells, so each depth has a smaller spacing.
 * When all nodes go to one spot, the section splits into two halves along a Hilbert curve, and the halves have no hub.
 */
export function spotGroups(graph: Graph, options: Partial<SpotOptions> = {}): Section {
  const o = { ...SPOT_DEFAULTS, ...options };
  const centers = graph.nodes.map((n) => center(n.box));
  const hubs = new Map<readonly number[], Point>();
  const tree = growSections(graph.nodes, o.cap, o.maxDepth, (list, cell) => {
    const points = list.map((i) => centers[i]!);
    const spots = spotsOf(points, cell, o.ratio, o.steps);
    const near = points.map((p) => {
      let best = 0;
      spots.forEach((q, k) => {
        if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 < (spots[best]!.x - p.x) ** 2 + (spots[best]!.y - p.y) ** 2) best = k;
      });
      return best;
    });
    const alone = near.every((k) => k === near[0]);
    const label = alone ? equalRuns(points, 2) : near;
    // Two sections of one parent need two digits, so the digits have no hole.
    return [...new Set(label)].sort((a, b) => a - b).map((k, digit) => {
      const part = list.filter((_, i) => label[i] === k);
      if (!alone) hubs.set(part, spots[k]!);
      return { digit, cell: nodeBounds(part.map((i) => graph.nodes[i]!)), list: part };
    });
  });
  const place = (s: Section): Section => {
    const hub = hubs.get(s.nodes);
    return { ...s, children: s.children.map(place), ...(hub ? { hub } : {}) };
  };
  return place(tree);
}

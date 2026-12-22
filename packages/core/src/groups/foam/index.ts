/**
 * The grouping rule `foam` (NAT-033): groups of equal size with round shapes, as the cells of a dry foam.
 */
import { center, type Point } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { growSections, nodeBounds } from "../kd/index.ts";
import { curveOrder } from "../lines/index.ts";

/** The options of the grouping rule `foam`. */
export interface FoamOptions {
  /** A section with more nodes splits. The default is 8. */
  readonly cap: number;
  /** The tree stops at this depth. The default is 16. */
  readonly maxDepth: number;
  /** The number of children of a section. The default is 4. */
  readonly k: number;
  /** The most rounds of swaps and new centers in each split. The default is 10. */
  readonly rounds: number;
}

/** The default options of the grouping rule `foam`. */
export const FOAM_DEFAULTS: Readonly<FoamOptions> = Object.freeze({ cap: 8, maxDepth: 16, k: 4, rounds: 10 });

/** The declarations of the options of the grouping rule `foam` (NAT-033). */
export const FOAM_SCHEMA: OptionSchema<FoamOptions> = {
  cap: { type: "integer", min: 1, max: 64, step: 1, marks: [4, 8, 16, 32], default: 8, describe: "The section limit. A section with more nodes splits." },
  maxDepth: { type: "integer", min: 1, max: 32, step: 1, default: 16, describe: "The tree stops at this depth." },
  k: { type: "integer", min: 2, max: 8, step: 1, default: 4, describe: "The number of children of a section." },
  rounds: { type: "integer", min: 0, max: 30, step: 1, marks: [0, 5, 10, 30], default: 10, describe: "The most rounds of swaps and new centers in each split." },
};

/** This function gives the group of each point: `k` runs of a Hilbert curve, with counts that differ by 1 or less. */
export function equalRuns(points: readonly Point[], k: number): number[] {
  const label = new Array<number>(points.length);
  curveOrder(points).forEach((i, r) => (label[i] = Math.floor((r * k) / points.length)));
  return label;
}

/** This function gives the mean of the points of each group. */
function means(points: readonly Point[], label: readonly number[], k: number): Point[] {
  const sum = Array.from({ length: k }, () => ({ x: 0, y: 0, n: 0 }));
  points.forEach((p, i) => {
    const s = sum[label[i]!]!;
    s.x += p.x;
    s.y += p.y;
    s.n++;
  });
  return sum.map((s) => ({ x: s.x / Math.max(1, s.n), y: s.y / Math.max(1, s.n) }));
}

/** This function gives the sum of the squared distances of the points to the mean of their group: the energy of the foam. */
export function foamEnergy(points: readonly Point[], label: readonly number[], k: number): number {
  const at = means(points, label, k);
  return points.reduce((s, p, i) => s + (p.x - at[label[i]!]!.x) ** 2 + (p.y - at[label[i]!]!.y) ** 2, 0);
}

/**
 * This function gives the group of each point, from `equalRuns`. In each round, two groups swap a pair of points when the swap lowers the energy. Then each center moves to the mean of its group.
 * A swap keeps the count of each group, and the energy does not go up.
 */
export function foamLabels(points: readonly Point[], k: number, rounds: number): number[] {
  const label = equalRuns(points, k);
  for (let round = 0; round < rounds; round++) {
    const at = means(points, label, k);
    const d = (i: number, g: number): number => (points[i]!.x - at[g]!.x) ** 2 + (points[i]!.y - at[g]!.y) ** 2;
    let swapped = false;
    for (let a = 0; a < k; a++)
      for (let b = a + 1; b < k; b++) {
        // The gain of a move to the other group, with the largest gain first.
        const gains = (own: number, to: number): { i: number; gain: number }[] =>
          points.flatMap((_, i) => (label[i] === own ? [{ i, gain: d(i, own) - d(i, to) }] : [])).sort((p, q) => q.gain - p.gain || p.i - q.i);
        const from = gains(a, b);
        const back = gains(b, a);
        for (let n = 0; n < Math.min(from.length, back.length) && from[n]!.gain + back[n]!.gain > 1e-6; n++) {
          label[from[n]!.i] = b;
          label[back[n]!.i] = a;
          swapped = true;
        }
      }
    if (!swapped) break;
  }
  return label;
}

/** This function makes a tree of sections from a rule. The rule gives the group of each node of a section: a number from 0 to `k - 1`. */
export function labelSections(graph: Graph, cap: number, maxDepth: number, k: number, labels: (list: readonly number[]) => readonly number[]): Section {
  return growSections(graph.nodes, cap, maxDepth, (list) => {
    const label = labels(list);
    return Array.from({ length: k }, (_, digit) => {
      const part = list.filter((_, i) => label[i] === digit);
      return { digit, cell: nodeBounds(part.map((i) => graph.nodes[i]!)), list: part };
    });
  });
}

/**
 * This function gives the tree of sections of the grouping rule `foam`. Each section with more than `cap` nodes splits into `k` groups with equal counts (`foamLabels`).
 * The cell of a section is the bounding box of its nodes. Two cells can overlap.
 */
export function foamGroups(graph: Graph, options: Partial<FoamOptions> = {}): Section {
  const o = { ...FOAM_DEFAULTS, ...options };
  const centers = graph.nodes.map((n) => center(n.box));
  return labelSections(graph, o.cap, o.maxDepth, o.k, (list) =>
    foamLabels(
      list.map((i) => centers[i]!),
      o.k,
      o.rounds,
    ),
  );
}

/**
 * The grouping rule `sorting` (NAT-039): the nodes sort into groups as mixed cells sort into tissues, because like cells stick more strongly.
 */
import { center, type Point } from "../../geom.ts";
import { edgeEnds } from "../../levels/opens.ts";
import { backboneLinks } from "../../levels/venation/index.ts";
import type { Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { equalRuns, labelSections } from "../foam/index.ts";

/** The options of the grouping rule `sorting`. */
export interface SortingOptions {
  /** A section with more nodes splits. The default is 8. */
  readonly cap: number;
  /** The tree stops at this depth. The default is 16. */
  readonly maxDepth: number;
  /** The number of children of a section. The default is 4. */
  readonly k: number;
  /** The cost of two neighbours on the board with two different groups. The default is 1. */
  readonly adhesion: number;
  /** The gain of an edge with its two ends in one group. The default is 1. */
  readonly edge: number;
  /** The cost of the squared distance of the count of a group from the mean count. The default is 0.1. */
  readonly size: number;
  /** The most sweeps over the nodes in each split. The default is 20. */
  readonly sweeps: number;
}

/** The default options of the grouping rule `sorting`. */
export const SORTING_DEFAULTS: Readonly<SortingOptions> = Object.freeze({ cap: 8, maxDepth: 16, k: 4, adhesion: 1, edge: 1, size: 0.1, sweeps: 20 });

/** The declarations of the options of the grouping rule `sorting` (NAT-039). */
export const SORTING_SCHEMA: OptionSchema<SortingOptions> = {
  cap: { type: "integer", min: 1, max: 64, step: 1, marks: [4, 8, 16, 32], default: 8, describe: "The section limit. A section with more nodes splits." },
  maxDepth: { type: "integer", min: 1, max: 32, step: 1, default: 16, describe: "The tree stops at this depth." },
  k: { type: "integer", min: 2, max: 8, step: 1, default: 4, describe: "The number of children of a section." },
  adhesion: { type: "number", min: 0, max: 2, step: 0.1, marks: [0, 1, 2], default: 1, describe: "The cost of two neighbours on the board with two different groups." },
  edge: { type: "number", min: 0, max: 2, step: 0.1, marks: [0, 1, 2], default: 1, describe: "The gain of an edge with its two ends in one group." },
  size: { type: "number", min: 0, max: 1, step: 0.05, marks: [0, 0.1, 0.5, 1], default: 0.1, describe: "The cost of the squared distance of the count of a group from the mean count." },
  sweeps: { type: "integer", min: 0, max: 50, step: 1, marks: [5, 20, 50], default: 20, describe: "The most sweeps over the nodes in each split." },
};

/** The weights of the energy of `sorting`. */
export type SortingWeights = Pick<SortingOptions, "adhesion" | "edge" | "size">;

/** This function gives the energy of the groups: the neighbours with two groups, minus the edges inside a group, and the cost of the counts. */
export function sortingEnergy(label: readonly number[], near: readonly (readonly [number, number])[], edges: readonly (readonly [number, number])[], k: number, w: SortingWeights): number {
  const count = new Array<number>(k).fill(0);
  for (const g of label) count[g]!++;
  const mean = label.length / k;
  const apart = near.filter(([a, b]) => label[a] !== label[b]).length;
  const inside = edges.filter(([a, b]) => label[a] === label[b]).length;
  return w.adhesion * apart - w.edge * inside + w.size * count.reduce((s, n) => s + (n - mean) ** 2, 0);
}

/**
 * This function sorts the nodes into groups with sweeps at the temperature 0. In each sweep, each node takes the group of a neighbour on the board when that lowers the energy the most.
 * The last node of a group stays, so no group becomes empty. The energy goes down with each move, and the sweeps stop when no node moves.
 */
export function sortLabels(start: readonly number[], near: readonly (readonly [number, number])[], edges: readonly (readonly [number, number])[], k: number, w: SortingWeights, sweeps: number): number[] {
  const label = [...start];
  const count = new Array<number>(k).fill(0);
  for (const g of label) count[g]!++;
  const lists = (pairs: readonly (readonly [number, number])[]): number[][] => {
    const out: number[][] = label.map(() => []);
    for (const [a, b] of pairs) {
      out[a]!.push(b);
      out[b]!.push(a);
    }
    return out;
  };
  const nearOf = lists(near);
  const edgeOf = lists(edges);
  for (let sweep = 0; sweep < sweeps; sweep++) {
    let moved = false;
    for (let i = 0; i < label.length; i++) {
      const own = label[i]!;
      if (count[own]! <= 1) continue;
      // The pull of each group: the neighbours and the edges of the node in it.
      const pull = new Array<number>(k).fill(0);
      const beside = new Set<number>();
      for (const j of nearOf[i]!) {
        pull[label[j]!]! += w.adhesion;
        beside.add(label[j]!);
      }
      for (const j of edgeOf[i]!) pull[label[j]!]! += w.edge;
      let best = own;
      let least = -1e-9;
      for (let g = 0; g < k; g++) {
        if (g === own || !beside.has(g)) continue;
        // A move from a group of a nodes to a group of b nodes changes the sum of the squares by 2 (b - a + 1).
        const change = pull[own]! - pull[g]! + w.size * 2 * (count[g]! - count[own]! + 1);
        if (change < least) {
          least = change;
          best = g;
        }
      }
      if (best === own) continue;
      label[i] = best;
      count[own]!--;
      count[best]!++;
      moved = true;
    }
    if (!moved) break;
  }
  return label;
}

/**
 * This function gives the tree of sections of the grouping rule `sorting`. Each split starts from `k` equal runs of a Hilbert curve (`equalRuns`), and `sortLabels` moves the nodes.
 * The neighbours on the board are the links of the Gabriel graph of the centers. The start is fixed, so the rule needs no seed.
 */
export function sortingGroups(graph: Graph, options: Partial<SortingOptions> = {}): Section {
  const o = { ...SORTING_DEFAULTS, ...options };
  const centers: Point[] = graph.nodes.map((n) => center(n.box));
  const ends = edgeEnds(graph);
  return labelSections(graph, o.cap, o.maxDepth, o.k, (list) => {
    const at = new Map(list.map((i, k) => [i, k]));
    const points = list.map((i) => centers[i]!);
    const edges = ends.flatMap(([a, b]): [number, number][] => {
      const p = at.get(a);
      const q = at.get(b);
      return p === undefined || q === undefined ? [] : [[p, q]];
    });
    return sortLabels(equalRuns(points, o.k), backboneLinks(points, "gabriel"), edges, o.k, o, o.sweeps);
  });
}

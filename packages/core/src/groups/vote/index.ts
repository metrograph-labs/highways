/**
 * The grouping rule `vote` (WILD-009): the other rules vote. Two neighbours merge early when most rules put them in one group (Strehl and Ghosh, 2002).
 */
import { center } from "../../geom.ts";
import type { Graph } from "../../model.ts";
import type { Section } from "../../sections.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { cutGroups } from "../cut/index.ts";
import { byDataGroup, keyGroups } from "../keys/index.ts";
import { kdGroups } from "../kd/index.ts";
import { levelCounts, mergeNeighbours, mergePairs, treeOfMerges } from "../linkage.ts";
import { mergedSections } from "../merge.ts";
import { quadtreeGroups } from "../quadtree/index.ts";

/** The options of the grouping rule `vote`. */
export interface VoteOptions {
  /** The weight of the vote of the rule `quadtree`. The default is 1. */
  readonly quadtree: number;
  /** The weight of the vote of the rule `kd`. The default is 1. */
  readonly kd: number;
  /** The weight of the vote of the rule `cut`. The default is 1. */
  readonly cut: number;
  /** The weight of the vote of the rule `keys`. It votes only when a node has a data group. The default is 1. */
  readonly keys: number;
  /** The number of the depths of each tree that vote. The default is 3. */
  readonly levels: number;
  /** The level ratio: each level has this many times fewer groups than the level below it. The default is 4. */
  readonly ratio: number;
}

/** The default options of the grouping rule `vote`. */
export const VOTE_DEFAULTS: Readonly<VoteOptions> = Object.freeze({ quadtree: 1, kd: 1, cut: 1, keys: 1, levels: 3, ratio: 4 });

/** This function gives the declaration of the weight of one rule. */
const weight = (rule: string) => ({ type: "number", min: 0, max: 1, step: 0.25, marks: [0, 0.5, 1], default: 1, describe: `The weight of the vote of the rule ${rule}.` }) as const;

/** The declarations of the options of the grouping rule `vote` (WILD-009). */
export const VOTE_SCHEMA: OptionSchema<VoteOptions> = {
  quadtree: weight("quadtree"),
  kd: weight("kd"),
  cut: weight("cut"),
  keys: weight("keys"),
  levels: { type: "integer", min: 1, max: 4, step: 1, default: 3, describe: "The number of the depths of each tree that vote." },
  ratio: { type: "number", min: 2, max: 8, step: 0.5, marks: [2, 4, 8], default: 4, describe: "Each level has this many times fewer groups than the level below it." },
};

/** This function gives the number of the section of each node at each depth from 1 to `levels`. A section that does not split keeps its nodes together. */
function ballots(root: Section, count: number, levels: number): Int32Array[] {
  const out: Int32Array[] = [];
  let shown = [root];
  for (let d = 1; d <= levels; d++) {
    shown = shown.flatMap((s) => (s.children.length > 0 ? s.children : [s]));
    const group = new Int32Array(count);
    shown.forEach((s, k) => s.nodes.forEach((i) => (group[i] = k)));
    out.push(group);
  }
  return out;
}

/**
 * This function gives the tree of sections of the grouping rule `vote`. Each link of the Delaunay graph gets the share of the votes that put its two nodes in one group.
 * A rule has one vote for each depth. The similarity of two groups is the mean vote over the links between them, and `mergeNeighbours` merges the best pair.
 * The levels cut the merge tree at `n / ratio` groups, `n / ratio^2` groups and so on.
 */
export function voteGroups(graph: Graph, options: Partial<VoteOptions> = {}): Section {
  const o = { ...VOTE_DEFAULTS, ...options };
  const { nodes } = graph;
  const n = nodes.length;
  const counts = levelCounts(n, Math.max(1.5, o.ratio));
  if (counts.length === 0) return mergedSections(nodes, []);
  const keyed = nodes.some((v, i) => byDataGroup(v, i) !== undefined);
  const voters = [
    { weight: o.quadtree, tree: () => quadtreeGroups(graph) },
    { weight: o.kd, tree: () => kdGroups(graph) },
    { weight: o.cut, tree: () => cutGroups(graph) },
    { weight: keyed ? o.keys : 0, tree: () => keyGroups(graph) },
  ].flatMap((v) => (v.weight > 0 ? [{ weight: v.weight, groups: ballots(v.tree(), n, o.levels) }] : []));
  const total = voters.reduce((s, v) => s + v.weight * v.groups.length, 0) || 1;
  const pairs = mergePairs(nodes.map((v) => center(v.box)));
  // The sum of the votes and the number of the links between two groups.
  const votes: Map<number, readonly [number, number]>[] = nodes.map(() => new Map());
  for (const [a, b] of pairs) {
    const sum = voters.reduce((s, v) => s + v.weight * v.groups.filter((g) => g[a] === g[b]).length, 0) / total;
    votes[a]!.set(b, [sum, 1]);
    votes[b]!.set(a, [sum, 1]);
  }
  const merges = mergeNeighbours(
    n,
    pairs,
    (a, b) => {
      const [sum, links] = votes[a]!.get(b)!;
      return sum / links;
    },
    (kept, gone) => {
      votes[kept]!.delete(gone);
      for (const [c, [sum, links]] of votes[gone]!) {
        if (c === kept) continue;
        const own = votes[kept]!.get(c) ?? [0, 0];
        const both = [own[0] + sum, own[1] + links] as const;
        votes[kept]!.set(c, both);
        votes[c]!.delete(gone);
        votes[c]!.set(kept, both);
      }
      votes[gone] = new Map();
    },
  );
  return treeOfMerges(nodes, merges, counts);
}

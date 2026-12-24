/**
 * The grouping rule `incumbent` (WILD-010): each node picks the group with the best payoff, and its group from before an edit pays a bonus. So a small edit changes few groups.
 */
import { center, type Point } from "../../geom.ts";
import { edgeEnds } from "../../levels/opens.ts";
import { backboneLinks } from "../../levels/venation/index.ts";
import type { Graph } from "../../model.ts";
import { allSections, type Section } from "../../sections.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { equalRuns, labelSections } from "../foam/index.ts";

/** The number options of the grouping rule `incumbent`. */
export interface IncumbentSettings {
  /** A section with more nodes splits. The default is 8. */
  readonly cap: number;
  /** The tree stops at this depth. The default is 16. */
  readonly maxDepth: number;
  /** The number of children of a section. The default is 4. */
  readonly k: number;
  /** The cost of each other node in the group of a node. The default is 0.1. */
  readonly crowd: number;
  /** The bonus of the group that a node had before the edit. The default is 2. */
  readonly bonus: number;
  /** The most sweeps over the nodes in each split. The default is 20. */
  readonly sweeps: number;
}

/** The groups of a drawing before an edit. The two graphs find the same node by its id. */
export interface IncumbentGroups {
  readonly graph: Graph;
  /** The tree of sections of `graph`. The tree of each grouping rule is correct here. */
  readonly tree: Section;
}

/** The options of the grouping rule `incumbent`. */
export interface IncumbentOptions extends IncumbentSettings {
  /** The groups before the edit. Without them, no node has a bonus. */
  readonly previous?: IncumbentGroups;
}

/** The default options of the grouping rule `incumbent`. */
export const INCUMBENT_DEFAULTS: Readonly<IncumbentSettings> = Object.freeze({ cap: 8, maxDepth: 16, k: 4, crowd: 0.1, bonus: 2, sweeps: 20 });

/** The declarations of the options of the grouping rule `incumbent` (WILD-010). */
export const INCUMBENT_SCHEMA: OptionSchema<IncumbentOptions> = {
  cap: { type: "integer", min: 1, max: 64, step: 1, marks: [4, 8, 16, 32], default: 8, describe: "The section limit. A section with more nodes splits." },
  maxDepth: { type: "integer", min: 1, max: 32, step: 1, default: 16, describe: "The tree stops at this depth." },
  k: { type: "integer", min: 2, max: 8, step: 1, default: 4, describe: "The number of children of a section." },
  crowd: { type: "number", min: 0.01, max: 1, step: 0.01, marks: [0.05, 0.1, 0.5], default: 0.1, describe: "The cost of each other node in the group of a node." },
  bonus: { type: "number", min: 0, max: 5, step: 0.5, marks: [0, 1, 2, 5], default: 2, describe: "The bonus of the group that a node had before the edit." },
  sweeps: { type: "integer", min: 0, max: 50, step: 1, marks: [5, 20, 50], default: 20, describe: "The most sweeps over the nodes in each split." },
  previous: { type: "object", describe: "The board before the edit and its tree of groups.", noDefault: { reason: "unset", describe: "No node has a bonus." } },
};

type Pairs = readonly (readonly [number, number])[];

/** The players of one split: the pairs of nodes that can be in one group, the edges, and the group of each node before the edit. The value -1 tells that a node had none. */
export interface GroupGame {
  /** The neighbours on the board. A node can go only to a group with one of its neighbours. */
  readonly near: Pairs;
  readonly edges: Pairs;
  readonly before: readonly number[];
}

/** The weights of the payoff of `incumbent`. */
export type IncumbentWeights = Pick<IncumbentSettings, "crowd" | "bonus">;

/** This function gives the potential of the groups: the edges in a group, minus `crowd` for each pair of nodes in a group, plus `bonus` for each node in its old group. */
export function groupPotential(label: readonly number[], game: GroupGame, w: IncumbentWeights): number {
  const count = new Map<number, number>();
  for (const g of label) count.set(g, (count.get(g) ?? 0) + 1);
  const pairs = [...count.values()].reduce((s, n) => s + (n * (n - 1)) / 2, 0);
  const inside = game.edges.filter(([a, b]) => label[a] === label[b]).length;
  return inside - w.crowd * pairs + w.bonus * label.filter((g, i) => g === game.before[i]).length;
}

/**
 * This function gives the groups after the best responses. In each sweep, each node in turn goes to the group with the best payoff, if that is better than its own.
 * The payoff of a group is its edges to the node, minus `crowd` for each other node in it, plus `bonus` for the old group of the node.
 * Each move raises `groupPotential` by the gain of its node, so the sweeps stop. The last node of a group stays, so no group becomes empty.
 */
export function bestResponses(start: readonly number[], game: GroupGame, k: number, w: IncumbentWeights, sweeps: number): number[] {
  const label = [...start];
  const count = new Array<number>(k).fill(0);
  for (const g of label) count[g]!++;
  const lists = (pairs: Pairs): number[][] => {
    const out: number[][] = label.map(() => []);
    for (const [a, b] of pairs) {
      if (a === b) continue;
      out[a]!.push(b);
      out[b]!.push(a);
    }
    return out;
  };
  const nearOf = lists(game.near);
  const edgeOf = lists(game.edges);
  for (let sweep = 0; sweep < sweeps; sweep++) {
    let moved = false;
    for (let i = 0; i < label.length; i++) {
      const own = label[i]!;
      if (count[own]! <= 1) continue;
      const linked = new Array<number>(k).fill(0);
      for (const j of edgeOf[i]!) linked[label[j]!]!++;
      const payoff = (g: number): number => linked[g]! - w.crowd * (count[g]! - (g === own ? 1 : 0)) + (g === game.before[i] ? w.bonus : 0);
      let best = own;
      let most = payoff(own) + 1e-9;
      for (const g of new Set(nearOf[i]!.map((j) => label[j]!).sort((a, b) => a - b))) {
        if (g === own || payoff(g) <= most) continue;
        best = g;
        most = payoff(g);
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

/** This function gives a reader of the old groups: for the nodes of a split, the child of the old section that has the most nodes in common, or -1. */
function oldGroups(previous: IncumbentGroups, k: number): (ids: readonly string[]) => number[] {
  const at = new Map(previous.graph.nodes.map((n, i) => [n.id, i]));
  const splits = allSections(previous.tree).filter((s) => s.children.length > 1);
  // The splits of each old node, and the child that holds it.
  const paths: { split: number; child: number }[][] = previous.graph.nodes.map(() => []);
  splits.forEach((s, split) => s.children.forEach((c, child) => c.nodes.forEach((i) => paths[i]!.push({ split, child }))));
  return (ids) => {
    const own = ids.map((id) => paths[at.get(id) ?? -1] ?? []);
    const common = new Map<number, number>();
    for (const path of own) for (const p of path) common.set(p.split, (common.get(p.split) ?? 0) + 1);
    let [best, most] = [-1, 0];
    for (const [split, n] of common) {
      const share = n / (splits[split]!.nodes.length + ids.length - n);
      if (share > most + 1e-12 || (share > most - 1e-12 && split < best)) [best, most] = [split, share];
    }
    // A child with a number of k or more has no place in the new split.
    return own.map((path) => path.find((p) => p.split === best && p.child < k)?.child ?? -1);
  };
}

/** This function gives the start of the best responses: the old groups, and for each other node the group of the nearest node that has one. */
function startLabels(points: readonly Point[], before: readonly number[], k: number): number[] {
  const known = before.flatMap((g, i) => (g < 0 ? [] : [i]));
  // The old groups serve only when they fill 2 groups or more. Otherwise the start is the start of a new drawing.
  if (new Set(known.map((i) => before[i])).size < 2) return equalRuns(points, k);
  return before.map((g, i) => {
    if (g >= 0) return g;
    let [best, least] = [known[0]!, Infinity];
    for (const j of known) {
      const d = (points[j]!.x - points[i]!.x) ** 2 + (points[j]!.y - points[i]!.y) ** 2;
      if (d < least) [best, least] = [j, d];
    }
    return before[best]!;
  });
}

/**
 * This function gives the tree of sections of the grouping rule `incumbent`. Each split starts from the old groups, or from `k` equal runs of a Hilbert curve (`equalRuns`).
 * Then `bestResponses` moves the nodes. The neighbours on the board are the links of the Gabriel graph of the centers.
 * The split of a section uses the old section with the largest share of common nodes. A new node starts in the group of its nearest node.
 */
export function incumbentGroups(graph: Graph, options: Partial<IncumbentOptions> = {}): Section {
  const { previous, ...rest } = options;
  const o: IncumbentSettings = { ...INCUMBENT_DEFAULTS, ...rest };
  const centers: Point[] = graph.nodes.map((n) => center(n.box));
  const ends = edgeEnds(graph);
  const old = previous && oldGroups(previous, o.k);
  return labelSections(graph, o.cap, o.maxDepth, o.k, (list) => {
    const at = new Map(list.map((i, k) => [i, k]));
    const points = list.map((i) => centers[i]!);
    const edges = ends.flatMap(([a, b]): [number, number][] => {
      const [p, q] = [at.get(a), at.get(b)];
      return p === undefined || q === undefined ? [] : [[p, q]];
    });
    const before = old ? old(list.map((i) => graph.nodes[i]!.id)) : list.map(() => -1);
    return bestResponses(startLabels(points, before, o.k), { near: backboneLinks(points, "gabriel"), edges, before }, o.k, o, o.sweeps);
  });
}

/**
 * The open order of a tree of sections: a list that opens one section after another, from the root.
 * Each prefix of the list is a zoom level, and a longer prefix is a finer level of the same tree. Thus the levels of one list always nest.
 */
import type { Graph } from "../model.ts";
import type { Section } from "../sections.ts";

/** The facts of one section for the order: its size, and what it shows when it opens. */
export interface OpenFacts {
  readonly section: Section;
  /** The new items of the open section: its children, or its nodes for a leaf, minus the section itself. */
  readonly added: number;
  /** The edges with their ends in two parts of the section. They are hidden until the section opens. */
  readonly edges: number;
  /** The pairs of parts with an edge between them: the links that the open section shows inside it. */
  readonly links: number;
}

/** One step of the open order: the section that opens, and the counts of the level after it. */
export interface OpenStep {
  readonly section: Section;
  readonly items: number;
  readonly links: number;
}

/** This function gives the two node indices of each edge with two known nodes. A loop does not count. */
export function edgeEnds(graph: Graph): [number, number][] {
  const index = new Map(graph.nodes.map((n, i) => [n.id, i]));
  const out: [number, number][] = [];
  for (const e of graph.edges) {
    const a = index.get(e.source.node);
    const b = index.get(e.target.node);
    if (a !== undefined && b !== undefined && a !== b) out.push([a, b]);
  }
  return out;
}

/** This function gives the parts of an open section: the nodes of each child, or each node of a leaf alone. */
const partsOf = (s: Section): readonly (readonly number[])[] => (s.children.length > 0 ? s.children.map((c) => c.nodes) : s.nodes.map((i) => [i]));

/**
 * This function gives the order that opens the sections of a tree, from the root to the leaves. A section comes after its parent.
 * Of the sections that can open, the section with the largest `score` opens first. A tie goes to the section that comes first in the walk of the tree.
 * A section with one node has nothing to open, and the order does not hold it.
 * Each step has the count of the items and of the links of its level. A link joins two items in one direction, as in `depths`.
 */
export function openOrder(graph: Graph, root: Section, score: (f: OpenFacts) => number): OpenStep[] {
  const ends = edgeEnds(graph);
  const at: number[][] = graph.nodes.map(() => []);
  ends.forEach(([a, b], e) => {
    at[a]!.push(e);
    at[b]!.push(e);
  });
  // The item of each node: a number for each part that is on the level.
  const owner = new Array<number>(graph.nodes.length).fill(0);
  let next = 1;
  const linkCount = new Map<number, number>();
  // The parts of a tree of n nodes number less than 4 n, so the key of a pair stays exact.
  const stride = 4 * graph.nodes.length + 4;
  const linkKey = (e: number): number => owner[ends[e]![0]]! * stride + owner[ends[e]![1]]!;
  const part = new Array<number>(graph.nodes.length).fill(-1);
  const facts = (section: Section): OpenFacts => {
    const parts = partsOf(section);
    parts.forEach((list, k) => {
      for (const i of list) part[i] = k;
    });
    const pairs = new Set<number>();
    let edges = 0;
    for (const i of section.nodes)
      for (const e of at[i]!) {
        const [a, b] = ends[e]!;
        if (a !== i || part[b]! < 0 || part[a] === part[b]) continue;
        edges++;
        pairs.add(part[a]! * parts.length + part[b]!);
      }
    for (const i of section.nodes) part[i] = -1;
    return { section, added: parts.length - 1, edges, links: pairs.size };
  };
  interface Entry {
    readonly section: Section;
    readonly score: number;
    readonly walk: number;
  }
  const ready: Entry[] = [];
  let seen = 0;
  const offer = (section: Section): void => {
    if (section.nodes.length >= 2) ready.push({ section, score: score(facts(section)), walk: seen++ });
  };
  offer(root);
  const out: OpenStep[] = [];
  let items = graph.nodes.length > 0 ? 1 : 0;
  while (ready.length > 0) {
    let best = 0;
    for (let k = 1; k < ready.length; k++) if (ready[k]!.score > ready[best]!.score || (ready[k]!.score === ready[best]!.score && ready[k]!.walk < ready[best]!.walk)) best = k;
    const { section } = ready.splice(best, 1)[0]!;
    const touched = new Set<number>();
    for (const i of section.nodes) for (const e of at[i]!) touched.add(e);
    const count = (by: number): void => {
      for (const e of touched) {
        if (owner[ends[e]![0]] === owner[ends[e]![1]]) continue;
        const key = linkKey(e);
        const n = (linkCount.get(key) ?? 0) + by;
        if (n > 0) linkCount.set(key, n);
        else linkCount.delete(key);
      }
    };
    count(-1);
    const parts = partsOf(section);
    for (const list of parts) {
      for (const i of list) owner[i] = next;
      next++;
    }
    count(1);
    items += parts.length - 1;
    out.push({ section, items, links: linkCount.size });
    for (const c of section.children) offer(c);
  }
  return out;
}

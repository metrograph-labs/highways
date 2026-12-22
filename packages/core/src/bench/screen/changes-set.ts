import { randomInt, stepRandom } from "@mark1russell7/layout-contract";
import { inflate, type Box } from "../../geom.ts";
import type { Edge, Graph, Node } from "../../model.ts";
import type { LayoutCell, LayoutChange } from "./forms.ts";
import type { ScreenFamily } from "./set.ts";

/** The changes that `applyChange` makes. The change `packed` comes from the packer. */
export type SequenceChange = Exclude<LayoutChange, "packed">;

/** The changes of each sequence of `changes-v1`, in their order. The step 0 is the board before the changes. */
export const CHANGE_STEPS: readonly SequenceChange[] = Object.freeze(["resize", "add", "remove", "reorder"] as const);

/** The least free space around a box that `applyChange` puts or grows. */
const FREE = 8;

/** This function examines that a box keeps the free space `FREE` to each node, without the node `except`. */
function isFree(nodes: readonly Node[], box: Box, except?: string): boolean {
  const g = inflate(box, FREE);
  return nodes.every((n) => n.id === except || n.box.x >= g.x + g.w || g.x >= n.box.x + n.box.w || n.box.y >= g.y + g.h || g.y >= n.box.y + n.box.h);
}

/** This function gives a copy of a list in a random order. */
function shuffled<T>(random: () => number, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(random, 0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** This function grows one node by a quarter to the right and down. A node with a fixed place of a plug (`at`) does not grow, because its plug must stay on the wall. */
function resize(graph: Graph, random: () => number): Graph {
  for (const n of shuffled(random, graph.nodes)) {
    if (n.ports?.some((p) => p.at !== undefined)) continue;
    const box = { ...n.box, w: Math.ceil(n.box.w * 1.25), h: Math.ceil(n.box.h * 1.25) };
    if (isFree(graph.nodes, box, n.id)) return { ...graph, nodes: graph.nodes.map((o) => (o === n ? { ...o, box } : o)) };
  }
  return graph;
}

/** This function adds one node with the size of another node at a free place, and two edges from it. With no free place in 64 tries, the node goes to the right of the board. */
function add(graph: Graph, random: () => number): Graph {
  const nodes = graph.nodes;
  if (nodes.length === 0) return graph;
  const ids = new Set(nodes.map((n) => n.id));
  let name = 0;
  while (ids.has(`new${name}`)) name++;
  const id = `new${name}`;
  const { w, h } = nodes[randomInt(random, 0, nodes.length - 1)]!.box;
  const x0 = Math.floor(Math.min(...nodes.map((n) => n.box.x)));
  const y0 = Math.floor(Math.min(...nodes.map((n) => n.box.y)));
  const x1 = Math.ceil(Math.max(...nodes.map((n) => n.box.x + n.box.w)));
  const y1 = Math.ceil(Math.max(...nodes.map((n) => n.box.y + n.box.h)));
  let box: Box = { x: x1 + 3 * FREE, y: y0, w, h };
  for (let t = 0; t < 64; t++) {
    const place = { x: randomInt(random, x0, x1), y: randomInt(random, y0, y1), w, h };
    if (isFree(nodes, place)) {
      box = place;
      break;
    }
  }
  const data = graph.edges.length > 0 ? graph.edges[randomInt(random, 0, graph.edges.length - 1)]!.data : undefined;
  const edges = shuffled(random, nodes)
    .slice(0, 2)
    .map((t, i): Edge => ({ id: `${id}.${i}`, source: { node: id }, target: { node: t.id }, ...(data ? { data } : {}) }));
  return { nodes: [...nodes, { id, box }], edges: [...graph.edges, ...edges] };
}

/** This function removes one node with its edges. Two nodes or more stay. */
function remove(graph: Graph, random: () => number): Graph {
  if (graph.nodes.length <= 2) return graph;
  const gone = graph.nodes[randomInt(random, 0, graph.nodes.length - 1)]!.id;
  return { nodes: graph.nodes.filter((n) => n.id !== gone), edges: graph.edges.filter((e) => e.source.node !== gone && e.target.node !== gone) };
}

/**
 * This function makes one seeded change of a graph with no frames and no obstacles. The same graph, change and seed give the same graph.
 * - `resize`: one node grows by a quarter, when its new box is free.
 * - `add`: one new node at a free place, with two edges.
 * - `remove`: one node goes, with its edges.
 * - `reorder`: only the order of the nodes and of the edges changes. The routes of a stable router do not move.
 */
export function applyChange(graph: Graph, change: SequenceChange, seed: number): Graph {
  const random = stepRandom(seed, `change:${change}`);
  switch (change) {
    case "resize":
      return resize(graph, random);
    case "add":
      return add(graph, random);
    case "remove":
      return remove(graph, random);
    case "reorder":
      return { nodes: shuffled(random, graph.nodes), edges: shuffled(random, graph.edges) };
  }
}

/** The share of the boxes that are on the board at each step of an arrival sequence, in eighths. The last step has each box. */
export const ARRIVAL_EIGHTHS: readonly number[] = Object.freeze([1, 2, 4, 6, 8]);

/**
 * This function gives one step of an online sequence. The board has the first boxes in a random order of arrival, and the edges between them.
 * The boxes and the edges stay in the order of their arrival. Thus each board starts with the board of the step before it, and the last step has each box of `graph`.
 */
export function arrivalBoard(graph: Graph, step: number, seed: number): Graph {
  const share = ARRIVAL_EIGHTHS[step];
  if (share === undefined) throw new RangeError(`The step ${step} is not a step of an arrival sequence. The steps are 0 to ${ARRIVAL_EIGHTHS.length - 1}.`);
  const nodes = shuffled(stepRandom(seed, "arrival"), graph.nodes);
  const at = new Map(nodes.map((n, i) => [n.id, i]));
  const here = Math.ceil((nodes.length * share) / 8);
  // An edge arrives with the later one of its two ends.
  const time = (e: Edge): number => Math.max(at.get(e.source.node)!, at.get(e.target.node)!);
  const edges = graph.edges.filter((e) => time(e) < here).sort((a, b) => time(a) - time(b));
  return { ...graph, nodes: nodes.slice(0, here), edges };
}

/** The name of the family of the step `step` of the online sequences of `family`: `<family>.arrive-0`, `<family>.arrive-1` and so on. */
export const arrivalFamily = (family: string, step: number): string => `${family}.arrive-${step}`;

/**
 * This function gives the families of the online sequences of `family` for the set `set`: one family for each step of `ARRIVAL_EIGHTHS`.
 * Boxes come, and no box moves or goes. A router sees only the boxes of its step, so it cannot use the boxes that come later.
 * Each step names the step before it as its `base`. Thus `route.stability.base.*` measures the routes that move when new boxes come.
 */
export function arrivalFamilies(family: ScreenFamily, set: string): ScreenFamily[] {
  return ARRIVAL_EIGHTHS.map((share, step): ScreenFamily => {
    const boxes = Math.ceil((family.make(0).nodes.length * share) / 8);
    // The values of the cell are powers of 10, and the limit between 10 and 100 is their geometric mean.
    const count: LayoutCell["count"] = boxes < 32 ? "10" : "100";
    return {
      name: arrivalFamily(family.name, step),
      shows: `${family.shows} The step ${step} of an online sequence: ${share} of 8 parts of the boxes are there.`,
      seeds: family.seeds,
      cell: { ...family.cell, count, mode: "online" },
      make: (k) => arrivalBoard(family.make(k), step, family.generator(k).seed),
      generator: (k) => {
        const { seed, ...base } = family.generator(k);
        return { name: "arrival", version: 1, params: { eighths: share, base }, seed };
      },
      ...(step > 0 ? { variant: (k: number) => ({ base: `${set}/${arrivalFamily(family.name, step - 1)}/s${k}`, change: "add" as const, step }) } : {}),
    };
  });
}

/** The name of the family of the step `step` of the sequences of `family`: `<family>.step-0-base`, `<family>.step-1-resize` and so on. */
export function stepFamily(family: string, step: number): string {
  return `${family}.step-${step}-${step === 0 ? "base" : CHANGE_STEPS[step - 1]!}`;
}

/**
 * This function gives the families of the change sequences of `family` for the set `set`: one family for each step.
 * The member `k` of each family is one step of the sequence `k`. Thus the split by members keeps each sequence in one part.
 * Each step names the step before it as its `base`. Thus the screen measures the stability of each change alone (`route.stability.base.*`).
 */
export function changeFamilies(family: ScreenFamily, set: string): ScreenFamily[] {
  const boards = new Map<string, Graph>();
  const board = (k: number, step: number): Graph => {
    const key = `${k}/${step}`;
    const kept = boards.get(key);
    if (kept) return kept;
    const made = step === 0 ? family.make(k) : applyChange(board(k, step - 1), CHANGE_STEPS[step - 1]!, family.generator(k).seed);
    boards.set(key, made);
    return made;
  };
  return Array.from({ length: CHANGE_STEPS.length + 1 }, (_, step): ScreenFamily => {
    const change = CHANGE_STEPS[step - 1];
    if (step === 0 || change === undefined) return { ...family, name: stepFamily(family.name, 0), shows: `${family.shows} The start of a change sequence.` };
    return {
      name: stepFamily(family.name, step),
      shows: `${family.shows} The step ${step} of a change sequence: ${change}.`,
      seeds: family.seeds,
      cell: { ...family.cell, mode: "incremental" },
      make: (k) => board(k, step),
      generator: (k) => {
        const { seed, ...base } = family.generator(k);
        return { name: "change", version: 1, params: { changes: CHANGE_STEPS.slice(0, step), base }, seed };
      },
      variant: (k) => ({ base: `${set}/${stepFamily(family.name, step - 1)}/s${k}`, change, step }),
    };
  });
}

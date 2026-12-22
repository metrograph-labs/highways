/**
 * The level strategy `frontier` (WILD-013): a zoom level is not one depth of the tree. The groups that show the most for each new element open first.
 */
import type { LevelLinkOptions } from "../../levels.ts";
import type { Level } from "../../model.ts";
import { openCut, type Section } from "../../sections.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { levelOfCut } from "../depths/index.ts";
import { openOrder, type OpenFacts } from "../opens.ts";

/** The options of the level strategy `frontier`. */
export interface FrontierOptions {
  /** The most elements of the far view: its items and its links. The default is 20. */
  readonly budget: number;
  /** The budget of each next level is this many times the budget before it. The default is 3. */
  readonly ratio: number;
  /** The weight of the nodes in the gain, against the edges that a section shows when it opens. The default is 0.5. */
  readonly nodes: number;
}

/** The default options of the level strategy `frontier`. */
export const FRONTIER_DEFAULTS: Readonly<FrontierOptions> = Object.freeze({ budget: 20, ratio: 3, nodes: 0.5 });

/** The declarations of the options of the level strategy `frontier` (WILD-013). */
export const FRONTIER_SCHEMA: OptionSchema<FrontierOptions> = {
  budget: { type: "integer", min: 4, max: 500, step: 1, marks: [20, 50, 100, 200], default: 20, describe: "The most elements of the far view: its items and its links." },
  ratio: { type: "number", min: 1.5, max: 8, step: 0.5, marks: [2, 3, 4], default: 3, describe: "The budget of each next level is this many times the budget before it." },
  nodes: { type: "number", min: 0, max: 1, step: 0.1, default: 0.5, describe: "The weight of the nodes in the gain, against the edges that a section shows when it opens." },
};

/** This function gives the gain of a section for each new element. The gain is the edges that it shows and its weighted nodes, over its new items and links. */
export function openGain(f: OpenFacts, nodes: number): number {
  return (f.edges + nodes * f.section.nodes.length) / Math.max(1, f.added + f.links);
}

/**
 * This function gives the zoom levels of the level strategy `frontier`. One greedy order opens the sections by `openGain`.
 * A level is the longest prefix of the order with at most its budget of items and links. Thus each level refines the level before it.
 * The first level is always there. A level that opens nothing new is not in the result. The last level has each node alone, with no limit.
 */
export function frontierLevels(input: LevelInput, options: Partial<FrontierOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { budget, ratio, nodes, ...link } = { ...FRONTIER_DEFAULTS, ...options };
  const { graph, root } = input;
  const order = openOrder(graph, root, (f) => openGain(f, nodes));
  const levels: Level[] = [];
  const open = new Set<Section>();
  let k = 0;
  for (let limit = budget; k < order.length; limit *= Math.max(1.1, ratio)) {
    const before = k;
    while (k < order.length && order[k]!.items + order[k]!.links <= limit) open.add(order[k++]!.section);
    if (k >= order.length) break;
    if (k > before || levels.length === 0) levels.push(levelOfCut(input, openCut(graph.nodes, root, (s) => open.has(s)), levels.length, false, link));
  }
  levels.push(levelOfCut(input, openCut(graph.nodes, root, () => true), levels.length, true, link));
  return levels;
}

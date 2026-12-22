/**
 * The level strategy `ladder` (WILD-011): a dynamic program picks the item counts of the zoom levels. Knuth and Plass pick the line breaks of a paragraph in the same way.
 */
import type { LevelLinkOptions } from "../../levels.ts";
import type { Level } from "../../model.ts";
import { openCut } from "../../sections.ts";
import type { LevelInput } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { levelOfCut } from "../depths/index.ts";
import { openOrder } from "../opens.ts";

/** The options of the level strategy `ladder`. */
export interface LadderOptions {
  /** The target ratio of the item counts of two levels in a row. The default is 4. */
  readonly ratio: number;
  /** The most elements of a level: its items and its links. The default is 100. */
  readonly budget: number;
  /** The cost of a level over the budget. The default is 1. */
  readonly over: number;
}

/** The default options of the level strategy `ladder`. */
export const LADDER_DEFAULTS: Readonly<LadderOptions> = Object.freeze({ ratio: 4, budget: 100, over: 1 });

/** The declarations of the options of the level strategy `ladder` (WILD-011). */
export const LADDER_SCHEMA: OptionSchema<LadderOptions> = {
  ratio: { type: "number", min: 2, max: 8, step: 0.5, marks: [2, 3, 4, 6], default: 4, describe: "The target ratio of the item counts of two levels in a row." },
  budget: { type: "integer", min: 20, max: 200, step: 5, marks: [20, 50, 100, 200], default: 100, describe: "The most elements of a level: its items and its links." },
  over: { type: "number", min: 0, max: 100, step: 1, marks: [0, 1, 10, 100], default: 1, describe: "The cost of a level over the budget." },
};

/** One candidate level: the count of its items and the count of its links. */
export interface Rung {
  readonly items: number;
  readonly links: number;
}

/** The most candidates that the dynamic program takes as they are. A longer list keeps only the candidates of `LADDER_GROWTH`. */
export const LADDER_CAP = 600;

/** In a long list, each candidate that stays has at least this many times the items of the one before it. */
const LADDER_GROWTH = 1.02;

/**
 * This function picks the levels of a ladder from its candidates, which go up in their item counts. It gives the indices of the best path from the first to the last candidate.
 * A step from `a` to `b` items has the error `x = b / (a * ratio)`, and it costs `((x - 1 / x) / 2)^2`. This is the square of `log(x)` for a small error, and a step that is too long costs as much as one that is too short.
 * It has no logarithm, so the choice is the same on each platform. A level over the budget adds `over`. The last candidate is always in the ladder, so its budget does not count.
 */
export function pickRungs(rungs: readonly Rung[], options: Partial<LadderOptions> = {}): number[] {
  const o = { ...LADDER_DEFAULTS, ...options };
  const n = rungs.length;
  if (n === 0) return [];
  const size = rungs.map((r) => Math.max(1, r.items));
  const cost = new Array<number>(n).fill(Infinity);
  const from = new Array<number>(n).fill(-1);
  cost[0] = 0;
  for (let j = 1; j < n; j++) {
    const extra = j < n - 1 && rungs[j]!.items + rungs[j]!.links > o.budget ? o.over : 0;
    for (let i = 0; i < j; i++) {
      const x = size[j]! / (size[i]! * o.ratio);
      const error = (x - 1 / x) / 2;
      const c = cost[i]! + error * error + extra;
      if (c < cost[j]! - 1e-12) {
        cost[j] = c;
        from[j] = i;
      }
    }
  }
  const path: number[] = [];
  for (let j = n - 1; j >= 0; j = from[j]!) path.push(j);
  return path.reverse();
}

/** This function gives the indices of the candidates to keep: each one, or the ones of `LADDER_GROWTH` in a long list. The first and the last always stay. */
function thin(rungs: readonly Rung[]): number[] {
  if (rungs.length <= LADDER_CAP) return rungs.map((_, i) => i);
  const keep: number[] = [0];
  for (let i = 1; i < rungs.length - 1; i++) if (rungs[i]!.items >= rungs[keep[keep.length - 1]!]!.items * LADDER_GROWTH) keep.push(i);
  return [...keep, rungs.length - 1];
}

/**
 * This function gives the zoom levels of the level strategy `ladder`. The largest section opens first, so the candidates are the item counts of one merge tree.
 * The first level is the root as one item. The last level has each node alone. `pickRungs` picks the levels between them.
 */
export function ladderLevels(input: LevelInput, options: Partial<LadderOptions> & Omit<LevelLinkOptions, "smooth"> = {}): Level[] {
  const { ratio, budget, over, ...link } = { ...LADDER_DEFAULTS, ...options };
  const { graph, root } = input;
  const order = openOrder(graph, root, (f) => f.section.nodes.length);
  const last = (depth: number): Level => levelOfCut(input, openCut(graph.nodes, root, () => true), depth, true, link);
  if (order.length === 0) return [last(0)];
  const all: Rung[] = [{ items: 1, links: 0 }, ...order];
  const kept = thin(all);
  const picked = pickRungs(
    kept.map((i) => all[i]!),
    { ratio, budget, over },
  ).map((k) => kept[k]!);
  // The rung i opens the first i sections of the order.
  const rank = new Map(order.map((s, i) => [s.section, i]));
  const levels = picked.slice(0, -1).map((i, depth) => levelOfCut(input, openCut(graph.nodes, root, (s) => (rank.get(s) ?? -1) >= 0 && rank.get(s)! < i), depth, false, link));
  return [...levels, last(levels.length)];
}

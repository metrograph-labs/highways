// The space between the links of the zoom levels: R12 over the links of each level but the last, for `depths` and the level strategies that move links.
// The screen of the step `levels` has no such value, and the keep rules of RULE-060 and RULE-061 ask for it.
// Start: `node scripts/link-gaps.ts [--set screen-v1] [--out <file>]`. The numbers come from the boards only, so a run on each computer gives the same file.
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { routeSeparation } from "../src/bench/measures/lanes.ts";
import { SCREEN_SETS } from "../src/bench/screen/index.ts";
import type { Graph, Level, Route } from "../src/model.ts";
import { sectionsRouter } from "../src/routers/sections.ts";
import type { Strategy } from "../src/strategies/model.ts";
import { catalogOperators } from "../src/strategies/unscreened.ts";

/** The level strategies of the table. The first one is the base. */
const STRATEGIES: Readonly<Record<string, Strategy<"levels"> | undefined>> = { depths: undefined, repel: catalogOperators.repel as unknown as Strategy<"levels">, nudge: catalogOperators.nudge as unknown as Strategy<"levels"> };

/** This function gives the links of a level as routes. Each link is its own edge. */
const linkRoutes = (level: Level): Route[] => level.links.map((l, i) => ({ edge: String(i), points: l.points }));

/** This function gives the sum of R12 over the levels but the last, and the count of these levels with two links or more. */
export function linkGaps(graph: Graph, level?: Strategy<"levels">): { readonly separation: number; readonly levels: number } {
  const { levels = [] } = sectionsRouter({ name: "sections", ...(level ? { level } : {}) }).route(graph);
  const read = levels.slice(0, -1).filter((l) => l.links.length > 1);
  return { separation: read.reduce((sum, l) => sum + routeSeparation(linkRoutes(l)), 0), levels: read.length };
}

/** One row of the table: a strategy on a screen set. */
export interface LinkGapRow {
  readonly set: string;
  readonly strategy: string;
  readonly boards: number;
  readonly levels: number;
  /** The mean of R12 over the levels. Lower is better. */
  readonly separation: number;
  /** The boards on which the sum is lower than that of `depths`, and the boards on which it is higher. */
  readonly better: number;
  readonly worse: number;
}

/** This function gives the rows of one screen set, with `depths` first. */
export function linkGapRows(set: string): LinkGapRow[] {
  const families = SCREEN_SETS[set]?.families;
  if (!families) throw new Error(`the set ${set} is not one of ${Object.keys(SCREEN_SETS).join(", ")}`);
  const boards = families.flatMap((f) => Array.from({ length: f.seeds }, (_, seed) => f.make(seed)));
  const base = boards.map((b) => linkGaps(b));
  return Object.entries(STRATEGIES).map(([strategy, level]) => {
    const own = level ? boards.map((b) => linkGaps(b, level)) : base;
    const levels = own.reduce((n, r) => n + r.levels, 0);
    const change = own.map((r, i) => r.separation - base[i]!.separation);
    return {
      set,
      strategy,
      boards: boards.length,
      levels,
      separation: Number((own.reduce((n, r) => n + r.separation, 0) / Math.max(1, levels)).toFixed(4)),
      better: change.filter((d) => d < -1e-9).length,
      worse: change.filter((d) => d > 1e-9).length,
    };
  });
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { set: { type: "string", multiple: true }, out: { type: "string" } } });
  const rows = (values.set ?? ["screen-v1", "screen-v2", "screen-v3"]).flatMap(linkGapRows);
  console.table(rows);
  if (values.out) writeFileSync(values.out, `${JSON.stringify(rows, null, 2)}\n`);
}

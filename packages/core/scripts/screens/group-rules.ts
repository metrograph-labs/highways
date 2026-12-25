// The grouping settings of the screen of GRP3: the options `boxCost`, `refine` and `band` of the rule `cut`.
// Start: `pnpm screen --step group --module scripts/screens/group-rules.ts`. The baselines are the built-in rules: `quadtree`, `keys`, `kd`, `cut`, `agglomerative`, `leiden`, `pack` and `termites`.
//
// The predictions, written before the first run on `screen-v1`, `screen-v2` and `screen-v3`. Each one compares with `cut` at its defaults.
// 1. `cut-box1` has fewer overlaps of the items (G5) and no larger share of the cut edges (G2) than 1.1 times `cut`.
// 2. `cut-box2` has the same overlaps as `cut-box1` or fewer, and more cut edges.
// 3. `cut-refine2` has the lowest share of the cut edges (G2) of the settings of `cut`, and more overlaps than `cut`.
import { CUT_DEFAULTS, cutGroups, type CutOptions } from "../../src/groups/cut/index.ts";
import { defineStrategy, type Strategy } from "../../src/strategies/model.ts";

/** This function makes a group strategy of `cut` with the name `name` and the options `options`. */
function variant(name: string, options: Partial<CutOptions>): Strategy<"group", object> {
  const o = { ...CUT_DEFAULTS, ...options };
  return defineStrategy({ step: "group", name, describe: `The settings ${JSON.stringify(o)}.`, defaults: {}, schema: {}, run: (graph) => cutGroups(graph, o) });
}

// The cost of a box on a line: 1 edge and 2 edges.
export const cutBox1 = variant("cut-box1", { boxCost: 1 });
export const cutBox2 = variant("cut-box2", { boxCost: 2 });

// Two passes over the nodes near a line, with the two band widths of the note, and with the cost of a box.
export const cutRefine2 = variant("cut-refine2", { refine: 2 });
export const cutRefine2Band2 = variant("cut-refine2-band2", { refine: 2, band: 2 });
export const cutBox1Refine2 = variant("cut-box1-refine2", { boxCost: 1, refine: 2 });

// A throwaway of the measure branch: the HWC-B values on the exact counter.
import { CASES } from "../src/cases.ts";
import { sharedRouter } from "../src/routers/shared.ts";
import { benchHighways } from "../src/bench/curves.ts";
const graph = CASES.find((c) => c.name === "case-many-groups")!.make();
for (const [name, order] of [["run", "run"], ["bundle", undefined]] as const) {
  const [, row] = benchHighways(sharedRouter({ name: "shared-all", ...(order ? { laneOrder: order } : {}) }), "case-many-groups", graph);
  console.log(name, "body", row!.crossings, "ends", row!.endCrossings);
}

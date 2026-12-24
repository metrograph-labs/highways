// The trees of a fan from the notes on nature, as highway strategies: drainage (NAT-011), branched transport (NAT-012), vascular growth (NAT-014) and space colonization (NAT-015).
// Start: `pnpm screen --step highway --strategy knee,bronchial --module scripts/screens/build-w7.ts`. The baseline is `shared`, and `knee` and `bronchial` are the older trees of a fan.
//
// The predictions, written before the first run on `screen-v1`, `screen-v2` and `screen-v3`:
// 1. No strategy adds a break of a hard rule, on each board.
// 2. Each strategy reads B1 `better` than `shared` on `screen-v2`, because each one bundles the edges of a node.
// 3. Each strategy reads R1 `worse` than `shared` on `screen-v2`, because a tree sees only its own node.
// 4. `vascular` has a lower median B1 than `branched` on `screen-v2`, because it places its junctions one at a time.
// 5. `branched` has a lower median of the largest merge angle (B6) than `drainage`, because it has a law for the angle.
import type { HighwayInput, HighwayPlan } from "../../src/highways/model.ts";
import { BRANCHED_DEFAULTS, branchedPlan, type BranchedOptions } from "../../src/highways/branched/index.ts";
import { COLONY_DEFAULTS, colonyPlan, type ColonyOptions } from "../../src/highways/colonies/index.ts";
import { DRAINAGE_DEFAULTS, drainagePlan, type DrainageOptions } from "../../src/highways/drainage/index.ts";
import { VASCULAR_DEFAULTS, vascularPlan, type VascularOptions } from "../../src/highways/vascular/index.ts";
import { defineStrategy, type Strategy } from "../../src/strategies/model.ts";
import { catalogOperators } from "../../src/strategies/unscreened.ts";

/** This function makes a highway strategy with the name `name` from the function `run` and the options `o`. */
function variant(name: string, o: object, run: (input: HighwayInput) => HighwayPlan): Strategy<"highway", object> {
  return defineStrategy({ step: "highway", name, describe: `The settings ${JSON.stringify(o)}.`, defaults: {}, schema: {}, maxNodes: 10_000, run });
}

const branched = (name: string, options: Partial<BranchedOptions>): Strategy<"highway", object> => {
  const o = { ...BRANCHED_DEFAULTS, ...options };
  return variant(name, o, (input) => branchedPlan(input, o));
};
const vascular = (name: string, options: Partial<VascularOptions>): Strategy<"highway", object> => {
  const o = { ...VASCULAR_DEFAULTS, ...options };
  return variant(name, o, (input) => vascularPlan(input, o));
};
const colonies = (name: string, options: Partial<ColonyOptions>): Strategy<"highway", object> => {
  const o = { ...COLONY_DEFAULTS, ...options };
  return variant(name, o, (input) => colonyPlan(input, o));
};
const drainage = (name: string, options: Partial<DrainageOptions>): Strategy<"highway", object> => {
  const o = { ...DRAINAGE_DEFAULTS, ...options };
  return variant(name, o, (input) => drainagePlan(input, o));
};

/** The four strategies at their defaults. */
export const trees = [catalogOperators.drainage, catalogOperators.branched, catalogOperators.vascular, catalogOperators.colonies];

// NAT-011: the shortest ways, and a strong pull of the trunks.
export const drainageS0 = drainage("drainage-s0", { sweeps: 0 });
export const drainageG2 = drainage("drainage-g0.2", { gamma: 0.2 });

// NAT-012: the shortest tree (the soap film of NAT-025), and the exponent of the law of Murray.
export const branchedA0 = branched("branched-a0", { alpha: 0 });
export const branchedA67 = branched("branched-a0.67", { alpha: 2 / 3 });

// NAT-014: the farthest target first.
export const vascularFar = vascular("vascular-far", { order: "far" });

// NAT-015: small steps, and a wide reach of each target.
export const coloniesS2 = colonies("colonies-s0.02", { step: 0.02 });
export const coloniesK3 = colonies("colonies-k3", { kill: 3 });

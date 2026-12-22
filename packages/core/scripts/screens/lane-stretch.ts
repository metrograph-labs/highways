// The variants of the screen of LANE-STRETCH: the router `shared` and `shared-all` with each stretch order.
// Start: `pnpm screen --step router --strategy shared,shared-all --module scripts/screens/lane-stretch.ts` in `packages/core`. The baselines are `shared` and `shared-all`.
// At the exit, the script writes an audit of the set `screen-v1` for each variant: the lane crossings (B5), the broken pairs, their sum, the lane crossings with the ends of each way (B5b) and the route time.
// A broken pair is a pair of lanes of a run in the order against the relation `bundle`. Its lanes cross at an end of the run, and B5 does not count it.
import { median as homeMedian } from "@mark1russell7/rigor-statistics";
import { laneBreaks, laneCrossings } from "../../src/bench/measures/lanes.ts";
import { inputGraph } from "../../src/bench/screen/forms.ts";
import { SCREEN_V1, screenInputs } from "../../src/bench/screen/set.ts";
import { laneStretches, type LaneRun, type LaneStretchOrder } from "../../src/lane-orders/stretch/index.ts";
import type { Graph, Result } from "../../src/model.ts";
import { sharedRouter, type SharedOptions } from "../../src/routers/shared.ts";
import { byCollection } from "../../src/routers/trunks.ts";
import { segmentsOf } from "../../src/segments.ts";
import { defineStrategy, type Strategy } from "../../src/strategies/model.ts";

/** This function gives the options of `shared` (with the rule `byCollection`) or `shared-all` (without a rule), with the stretch order `method`. */
function optionsOf(name: string, all: boolean, method: LaneStretchOrder): SharedOptions {
  return { name, maxNodes: 10_000, stretchOrder: method, ...(all ? {} : { rule: byCollection }) };
}

/** This function makes a router strategy of `shared` or `shared-all` with the stretch order `method`. */
function variant(name: string, all: boolean, method: LaneStretchOrder): Strategy<"router", object> {
  const describe = `The router \`${all ? "shared-all" : "shared"}\` with the stretch order \`${method}\` (LANE-STRETCH).`;
  const run = (graph: Graph): Result => sharedRouter(optionsOf(name, all, method)).route(graph);
  return defineStrategy({ step: "router", name, describe, defaults: {}, schema: {}, maxNodes: 10_000, run });
}

export const sharedConsensus = variant("shared-stretch-consensus", false, "consensus");
export const sharedPeriphery = variant("shared-stretch-periphery", false, "periphery");
export const sharedSifting = variant("shared-stretch-sifting", false, "sifting");
export const sharedAllConsensus = variant("shared-all-stretch-consensus", true, "consensus");
export const sharedAllPeriphery = variant("shared-all-stretch-periphery", true, "periphery");
export const sharedAllSifting = variant("shared-all-stretch-sifting", true, "sifting");

/** This function gives the runs of a result with their routes. */
function runsOf(result: Result): LaneRun[] {
  const byEdge = new Map(result.routes.map((r) => [r.edge, r] as const));
  return (result.runs ?? []).map((run) => ({ points: run.points, routes: run.edges.map((e) => byEdge.get(e)!) }));
}

/** The audit of one variant on the set: the sums over the inputs, and the route time of each input. */
interface Audit {
  inputs: number;
  laneCrossings: number;
  brokenPairs: number;
  brokenDistinct: number;
  crossings: number;
  stretches: number;
  joinedRuns: number;
  ms: number[];
}

/** This function gives the median of a list of numbers, or 0 for an empty list. */
const medianOrZero = (xs: readonly number[]): number => (xs.length === 0 ? 0 : homeMedian(xs));

/** This function routes each input of the set with each variant, and gives the audit by variant and the B5 of each input. */
function audit(): { totals: Record<string, Omit<Audit, "ms"> & { total: number; msMedian: number; msSum: number }>; perInput: Record<string, Record<string, number>> } {
  const inputs = screenInputs(SCREEN_V1).map((input) => ({ id: input.id, graph: inputGraph(input) }));
  const totals: Record<string, Omit<Audit, "ms"> & { total: number; msMedian: number; msSum: number }> = {};
  const perInput: Record<string, Record<string, number>> = {};
  for (const all of [false, true]) {
    for (const method of ["none", "consensus", "periphery", "sifting"] as const) {
      const name = `${all ? "shared-all" : "shared"}${method === "none" ? "" : `-stretch-${method}`}`;
      const a: Audit = { inputs: 0, laneCrossings: 0, brokenPairs: 0, brokenDistinct: 0, crossings: 0, stretches: 0, joinedRuns: 0, ms: [] };
      for (const { id, graph } of inputs) {
        const router = sharedRouter(optionsOf(name, all, method));
        router.route(graph);
        const times: number[] = [];
        let result: Result | undefined;
        for (let k = 0; k < 3; k++) {
          const t0 = performance.now();
          result = router.route(graph);
          times.push(performance.now() - t0);
        }
        const runs = runsOf(result!);
        const segments = segmentsOf(result!);
        const b5 = laneCrossings(segments);
        a.inputs++;
        a.laneCrossings += b5;
        const broken = laneBreaks(segments, result!.routes);
        a.brokenPairs += broken.count;
        a.brokenDistinct += broken.breaks;
        a.crossings += broken.crossings;
        for (const s of laneStretches(runs, { method: method === "none" ? "consensus" : method })) {
          if (s.runs.length < 2) continue;
          a.stretches++;
          a.joinedRuns += s.runs.length;
        }
        a.ms.push(medianOrZero(times));
        (perInput[id] ??= {})[name] = b5;
      }
      totals[name] = { inputs: a.inputs, laneCrossings: a.laneCrossings, brokenPairs: a.brokenPairs, brokenDistinct: a.brokenDistinct, crossings: a.crossings, total: a.laneCrossings + a.brokenDistinct, stretches: a.stretches, joinedRuns: a.joinedRuns, msMedian: medianOrZero(a.ms), msSum: a.ms.reduce((x, y) => x + y, 0) };
    }
  }
  return { totals, perInput };
}

process.on("exit", () => {
  const { totals, perInput } = audit();
  console.log(`lane-stretch audit: ${JSON.stringify({ node: process.version, set: SCREEN_V1.id, totals })}`);
  console.log(`lane-stretch b5: ${JSON.stringify(perInput)}`);
});

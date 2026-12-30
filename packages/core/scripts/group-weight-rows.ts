import { mean } from "@mark1russell7/rigor-statistics";
import { bundlePurity } from "../src/bench/measures/bundles.ts";
import { drawnSegments } from "../src/bench/measures/routes.ts";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { screenInputs } from "../src/bench/screen/set.ts";
import { dist } from "../src/geom.ts";
import { highwayRouterStrategy } from "../src/highways/router.ts";
import type { Graph } from "../src/model.ts";
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { getStrategy } from "../src/strategies/model.ts";

/** The schema of the record of the group term. */
export const GROUP_WEIGHT_SCHEMA = "group-weight/1";

/** The highway strategies with the option `groupWeight`. */
export const GROUP_WEIGHT_STRATEGIES = ["fdeb", "hdbscan", "spectral", "resistance"] as const;

/** The weights of the sweep. */
export const GROUP_WEIGHTS = [0, 0.25, 0.5, 0.75, 1] as const;

/** The largest number of edges of an input of the sweep. */
export const GROUP_WEIGHT_EDGES = 400;

/** One strategy with one weight, over the inputs. */
export interface GroupWeightRow {
  readonly strategy: string;
  readonly weight: number;
  /** The mean bundle purity over the inputs. Higher is better. */
  readonly purity: number;
  /** The mean ink over the inputs, as a ratio to the ink with a weight of 0. Lower is better. */
  readonly ink: number;
}

/** The record of the sweep. */
export interface GroupWeightRecord {
  readonly schema: typeof GROUP_WEIGHT_SCHEMA;
  readonly inputs: readonly string[];
  readonly rows: readonly GroupWeightRow[];
}

/** This function gives the inputs of the sweep: each input of the screen set with two groups or more, and at most `GROUP_WEIGHT_EDGES` edges. */
export function groupWeightInputs(): { readonly id: string; readonly graph: Graph }[] {
  const out: { readonly id: string; readonly graph: Graph }[] = [];
  for (const i of screenInputs()) {
    const graph = inputGraph(i);
    const groups = new Set(graph.edges.map((e) => e.data?.["collection"]).filter((c) => c !== undefined));
    if (groups.size > 1 && graph.edges.length <= GROUP_WEIGHT_EDGES) out.push({ id: i.id, graph });
  }
  return out;
}

const round = (v: number): number => Math.round(v * 1e4) / 1e4;

/** This function runs the sweep. The first weight of `weights` is 0, because each ink is a ratio to the ink of that weight. */
export function groupWeightRecord(inputs = groupWeightInputs(), weights: readonly number[] = GROUP_WEIGHTS): GroupWeightRecord {
  if (weights[0] !== 0) throw new RangeError("The first weight of the sweep must be 0.");
  const rows: GroupWeightRow[] = [];
  for (const strategy of GROUP_WEIGHT_STRATEGIES) {
    const router = highwayRouterStrategy(getStrategy(STRATEGIES, "highway", strategy));
    const base: number[] = [];
    for (const weight of weights) {
      const purity: number[] = [];
      const ink: number[] = [];
      inputs.forEach(({ graph }, i) => {
        const { routes } = router.run(graph, { groupWeight: weight } as never);
        purity.push(bundlePurity(graph, routes).value);
        let sum = 0;
        for (const [a, b] of drawnSegments(routes)) sum += dist(a, b);
        if (weight === 0) base[i] = sum;
        ink.push(sum / base[i]!);
      });
      rows.push({ strategy, weight, purity: round(mean(purity)), ink: round(mean(ink)) });
    }
  }
  return { schema: GROUP_WEIGHT_SCHEMA, inputs: inputs.map((i) => i.id), rows };
}

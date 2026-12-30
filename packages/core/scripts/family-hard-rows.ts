/**
 * This module makes the record `family-hard/1`: a search for hard cases over the dimensions of one corpus family.
 * A case is hard here when the order of the routers on it is far from their order on each family of the record `family-order/1`.
 *
 * The genetic search of `@mark1russell7/strategy-search` reads each case on the seeds of `SEARCH_SEEDS`. The record keeps one row for each evaluation.
 * The search picks the best of many reads, so its own number is too good. The record `family-order/1` reads the chosen case again on other seeds.
 */
import type { CorpusDimension } from "@mark1russell7/layout-contract";
import { evolve } from "@mark1russell7/strategy-search";
import { STRATEGY_SPACE_SCHEMA, type StrategyConfig, type StrategySpace } from "@mark1russell7/strategy-space";
import { createFamilyRegistry, type DimensionValues, type HighwaysFamily } from "../src/families/index.ts";
import type { Router } from "../src/model.ts";
import { boardOrder, meanOrder, nearestOf, round4, routersOf, type FamilyRead, type OrderRecord } from "./family-order-rows.ts";

/** The command that writes the record of batch 9 again. */
export const REGENERATE = "node packages/core/scripts/family-hard.ts snare packages/core/scripts/data/family-hard/record.json";
/** This function gives the command that writes the record of a candidate of batch 10 again. */
export const regenerate10 = (family: string): string => `node packages/core/scripts/family-hard.ts ${family} packages/core/scripts/data/family-hard/${family}.json 10`;
/** The version of the record. */
export const SCHEMA = "family-hard/1";
/** The seeds of the boards of an evaluation. The record `family-order/1` reads the seeds from 0, so no board is in the two records. */
export const SEARCH_SEEDS: readonly number[] = [100, 101, 102, 103];
/** The name of the search. `seedOf` gives its seed. */
export const SEARCH_NAME = "family-hard";
/** The count of the evaluations of the search. */
export const EVALUATIONS = 400;
/** The least mean count of edges of a case. A board with fewer edges tells little about a router. */
export const MIN_EDGES = 8;
/** The largest mean count of boxes and edges of a case. A reader can follow a board of this size. */
export const MAX_SIZE = 160;

/** This function gives the search space of a family: one stage for each dimension, with the range of the dimension. */
export function familySpace(family: HighwaysFamily): StrategySpace {
  const param = (d: CorpusDimension) => ({
    name: d.name,
    kind: d.kind,
    ...(d.min === undefined ? {} : { min: d.min }),
    ...(d.max === undefined ? {} : { max: d.max }),
    ...(d.values === undefined ? {} : { values: d.values }),
    default: d.default,
  });
  return {
    schema: STRATEGY_SPACE_SCHEMA,
    engine: `family.${family.name}`,
    version: String(family.version),
    stages: family.dimensions.map((d) => ({ name: d.name, options: [{ id: "value", params: [param(d)] }] })),
  } as StrategySpace;
}

/** This function gives the dimension values of a config of `familySpace`. */
export function dimsOf(config: StrategyConfig): DimensionValues {
  return Object.assign({}, ...Object.values(config.stages).map((s) => s?.params ?? {})) as DimensionValues;
}

/** One evaluation of the search: the values of the dimensions, the distance to the nearest family and the size of the board. */
export interface HardRow {
  readonly index: number;
  readonly generation: number;
  readonly status: string;
  readonly dims: DimensionValues;
  /** The distance to the nearest family of `family-order/1`, or `null` when the case is not a read. */
  readonly distance: number | null;
  /** The mean count of the boxes and the edges. */
  readonly size: number | null;
  readonly front: boolean;
}

/** The record of a search. */
export interface HardRecord {
  readonly schema: typeof SCHEMA;
  readonly regenerate: string;
  readonly family: string;
  readonly run: string;
  readonly seed: number;
  readonly seeds: readonly number[];
  readonly stop: string;
  readonly counts: Readonly<Record<string, number>>;
  /** The row with the largest distance that keeps the two constraints. */
  readonly best: HardRow;
  readonly rows: readonly HardRow[];
}


/** This function reads one case: its distance to the nearest family, its size and the constraints that it breaks. */
export function readCase(family: HighwaysFamily, dims: DimensionValues, today: readonly FamilyRead[], routers: readonly Router[]): { breaks: string[]; values: { distance: number; size: number } } {
  const registry = createFamilyRegistry([family]);
  const graphs = SEARCH_SEEDS.map((seed) => registry.generate(family.name, seed, dims).graph);
  const edges = graphs.reduce((s, g) => s + g.edges.length, 0) / graphs.length;
  const size = edges + graphs.reduce((s, g) => s + g.nodes.length, 0) / graphs.length;
  const breaks = [...(edges < MIN_EDGES ? ["few-edges"] : []), ...(size > MAX_SIZE ? ["too-large"] : [])];
  // A case that breaks a constraint cannot win, so the search spends no route on it.
  if (breaks.length > 0) return { breaks, values: { distance: 0, size } };
  return { breaks, values: { distance: round4(nearestOf(meanOrder(graphs.map((g) => boardOrder(g, routers))), today).distance), size } };
}

/** This function starts the search on a family, against the reads of the families of today in a record `family-order/1`. */
export function hardRecord(family: HighwaysFamily, order: Pick<OrderRecord, "today" | "routers">, evaluations: number = EVALUATIONS, regenerate: string = REGENERATE): HardRecord {
  const routers = routersOf(order.routers);
  const run = evolve(familySpace(family), {
    objectives: [
      { name: "distance", goal: "max" },
      { name: "size", goal: "min", unit: "boxes and edges" },
    ],
    evaluate: (config) => readCase(family, dimsOf(config), order.today, routers),
    seed: SEARCH_NAME,
    evaluations,
    evaluator: SCHEMA,
  });
  const rows = run.rows.map((r): HardRow => ({ index: r.index, generation: r.generation, status: r.status, dims: dimsOf(run.configs[r.config]!), distance: r.values["distance"] ?? null, size: r.values["size"] ?? null, front: r.front }));
  const best = rows.filter((r) => r.status === "feasible").sort((a, b) => b.distance! - a.distance!)[0];
  if (best === undefined) throw new RangeError(`The search on ${family.name} has no case that keeps the constraints.`);
  return { schema: SCHEMA, regenerate, family: family.name, run: run.run, seed: run.seed, seeds: SEARCH_SEEDS, stop: run.stop, counts: { ...run.counts }, best, rows };
}

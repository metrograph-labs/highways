// The corpus families of highways on the shared registry of `@mark1russell7/layout-contract` (CORPUS-GEN, L45).
import { createFamilyRegistry, type FamilyRegistry } from "@mark1russell7/layout-contract";
import { CELLS } from "./cells.ts";
import { HUB_CHAIN, MANY_GROUPS, PACKED_GRID } from "./cases.ts";
import { COVERAGE_FAMILIES } from "./coverage.ts";
import { DENSE_GROUPS, SMALL_CLUSTERED, TINY_UNIFORM } from "./fixtures.ts";
import { WEEKLY_FAMILIES } from "./weekly.ts";
import type { HighwaysBoard, HighwaysFamily } from "./model.ts";

export * from "./model.ts";
export { DENSE_GROUPS, FIXTURE_LAYOUTS, FIXTURE_LOCALITY, fixtureParams, fixtureSpecOf, SMALL_CLUSTERED, TINY_UNIFORM } from "./fixtures.ts";
export { CELL_COUNTS, CELL_GROUPS, CELL_OBSTACLES, CELL_PORTS, CELL_SHAPES, CELL_SIZES, CELLS, cellsCell } from "./cells.ts";
export { HUB_CHAIN, MANY_GROUPS, PACKED_GRID } from "./cases.ts";
export { BIPARTITE, BIPARTITE_LAYOUTS, COVERAGE_FAMILIES, FAN_OUT, FRAME_ROWS, LOCAL_MESH, PIPELINE, SPARSE_LONG, THIN_BARS, TWO_HUBS, UNEVEN_SIZES } from "./coverage.ts";
export { MACRO_PINS, RANDOM_BLOCKS, TREEMAP } from "./batch-10.ts";
export { CARPET, COMMIT_GRAPH, REVERSAL, SMALL_WORLD, SNARE, STAIRCASE, TASK_PLAN, TILE_LADDER } from "./batch-9.ts";
export { ARC_ROW, BOTTLENECK, BRICKS, BUS, BUTTERFLY, CHANNEL, COMB, ESCAPE, GEOMETRIC, LATTICE_X, LAYERED, MAZE, NESTED, PARALLEL_EDGES, PINWHEEL, RINGS, SCHEMA, SPIRAL, SWIMLANES, SWITCHBOX, TREE, WALLED_LEVEL, WEEKLY_FAMILIES } from "./weekly.ts";
// The parts of the shared registry that a host of the families uses. The site imports only `@mark1russell7/highways`.
export {
  createFamilyRegistry,
  DEFAULT_RNG,
  dimensionAt,
  dimensionUnit,
  familyKind,
  levelsOf,
  paramProblem,
  type CorpusDimension,
  type CorpusFamily,
  type DimensionValues,
  type FamilyRegistry,
  type GenerateContext,
  type ParamValue,
} from "@mark1russell7/layout-contract";

/**
 * The corpus families of highways. The first 15 families have the order of the screen sets, and each one at its defaults makes the board of its screen family.
 * The first 6 families are the families of `screen-v1` and `screen-v2`. The 9 families of `COVERAGE_FAMILIES` follow them (CORPUS-FAMILIES).
 *
 * The families of `WEEKLY_FAMILIES` come last (FAMILIES-WEEKLY). The list can grow, and no set changes. Only `walled-level` is in a screen set (`screen-v8`).
 *
 * An import registers nothing. A host makes a registry with `createFamilyRegistry(HIGHWAYS_FAMILIES)`, or with the lists of other engines too.
 */
export const HIGHWAYS_FAMILIES: readonly HighwaysFamily[] = Object.freeze([TINY_UNIFORM, SMALL_CLUSTERED, DENSE_GROUPS, HUB_CHAIN, MANY_GROUPS, PACKED_GRID, ...COVERAGE_FAMILIES, ...WEEKLY_FAMILIES]);

/**
 * The families whose dimensions are the cells of an input. They are controls, not worst cases, and they have their own list.
 * Thus the records that read each family of `HIGHWAYS_FAMILIES` do not change.
 */
export const CELL_FAMILIES: readonly HighwaysFamily[] = Object.freeze([CELLS]);

/** This list names the families whose edges carry the key `data.collection`. With no key, `shared` has 0 ways, and it is `corners` with other tie breaks. */
export const KEYED_FAMILIES: readonly string[] = Object.freeze(["tiny-uniform", "small-clustered", "dense-groups"]);

/** This function gives a new registry of `HIGHWAYS_FAMILIES`. */
export function highwaysRegistry(): FamilyRegistry<HighwaysBoard> {
  return createFamilyRegistry(HIGHWAYS_FAMILIES);
}

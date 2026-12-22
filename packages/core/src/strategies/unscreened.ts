/**
 * The operators from the catalog of ideas that have code and tests, and no recorded numbers yet. A caller reaches each one by its key, for example `plugs/golden`.
 * They are not in `STRATEGIES`, so the space of the strategies, its counts and its default routes stay the same. An operator moves there after its screen.
 */
import { foamGroups, FOAM_DEFAULTS, FOAM_SCHEMA, type FoamOptions } from "../groups/foam/index.ts";
import { LINE_GROUP_DEFAULTS, LINE_GROUP_SCHEMA, lineGroups, type LineGroupOptions } from "../groups/lines/index.ts";
import { SORTING_DEFAULTS, SORTING_SCHEMA, sortingGroups, type SortingOptions } from "../groups/sorting/index.ts";
import { BRANCHED_DEFAULTS, BRANCHED_SCHEMA, branchedPlan, type BranchedOptions } from "../highways/branched/index.ts";
import { COLONY_DEFAULTS, COLONY_SCHEMA, colonyPlan, type ColonyOptions } from "../highways/colonies/index.ts";
import { DRAINAGE_DEFAULTS, DRAINAGE_SCHEMA, drainagePlan, type DrainageOptions } from "../highways/drainage/index.ts";
import { VASCULAR_DEFAULTS, VASCULAR_SCHEMA, vascularPlan, type VascularOptions } from "../highways/vascular/index.ts";
import { FRONTIER_DEFAULTS, FRONTIER_SCHEMA, frontierLevels, type FrontierOptions } from "../levels/frontier/index.ts";
import { LADDER_DEFAULTS, LADDER_SCHEMA, ladderLevels, type LadderOptions } from "../levels/ladder/index.ts";
import { GOLDEN_DEFAULTS, GOLDEN_SCHEMA, goldenEnds, type GoldenOptions } from "../plugs/golden/index.ts";
import { SPILL_DEFAULTS, SPILL_SCHEMA, spillEnds, type SpillOptions } from "../plugs/spill/index.ts";
import { FILL_DEFAULTS, FILL_OWN_SCHEMA, fillRoom, type FillOptions } from "../room/fill/index.ts";
import { REMODEL_DEFAULTS, REMODEL_OWN_SCHEMA, remodelRoom, type RemodelOptions } from "../room/remodel/index.ts";
import { ROOM_SPRING_DEFAULTS, ROOM_SPRING_OWN_SCHEMA, springRoom, type RoomSpringOptions } from "../room/springs/index.ts";
import { stressStrategy, type StressOptions } from "../routers/stress/index.ts";
import { defineStrategy, type AnyStrategy, type Strategy } from "./model.ts";
import { ROOM_SCHEMA } from "./schemas.ts";

const { gutter, spacing, router, lanes, snap, passes, bends } = ROOM_SCHEMA;

/** The operators from the catalog without recorded numbers, one record for each step. */
export const catalogOperators: {
  readonly stress: Strategy<"router", StressOptions>;
  readonly spill: Strategy<"plugs", SpillOptions>;
  readonly golden: Strategy<"plugs", GoldenOptions>;
  readonly lines: Strategy<"group", LineGroupOptions>;
  readonly foam: Strategy<"group", FoamOptions>;
  readonly sorting: Strategy<"group", SortingOptions>;
  readonly drainage: Strategy<"highway", DrainageOptions>;
  readonly branched: Strategy<"highway", BranchedOptions>;
  readonly vascular: Strategy<"highway", VascularOptions>;
  readonly colonies: Strategy<"highway", ColonyOptions>;
  readonly frontier: Strategy<"levels", FrontierOptions>;
  readonly ladder: Strategy<"levels", LadderOptions>;
  readonly fill: Strategy<"room", FillOptions>;
  readonly remodel: Strategy<"room", RemodelOptions>;
  readonly springs: Strategy<"room", RoomSpringOptions>;
} = Object.freeze({
  stress: stressStrategy,
  spill: defineStrategy<"plugs", SpillOptions>({
    step: "plugs",
    name: "spill",
    describe: "Each side has room for a number of plugs (WILD-004). The ends that do not fit go to the next side, and the end with the least gain of angle goes first.",
    defaults: { ...SPILL_DEFAULTS },
    schema: SPILL_SCHEMA,
    run: (input, o) => spillEnds(input, o),
  }),
  golden: defineStrategy<"plugs", GoldenOptions>({
    step: "plugs",
    name: "golden",
    describe: "The plugs of a side sit at golden-ratio steps (NAT-032). A new edge takes a new slot in one of the largest gaps, and no other plug of the side moves.",
    defaults: { ...GOLDEN_DEFAULTS },
    schema: GOLDEN_SCHEMA,
    run: (input, o) => goldenEnds(input, o),
  }),
  lines: defineStrategy<"group", LineGroupOptions>({
    step: "group",
    name: "lines",
    describe: "The nodes go along a Hilbert curve, and the curve breaks into groups as a paragraph breaks into lines (WILD-008). The breaks cut few edges and keep the groups near one size.",
    defaults: { ...LINE_GROUP_DEFAULTS },
    schema: LINE_GROUP_SCHEMA,
    run: (graph, o) => lineGroups(graph, o),
  }),
  foam: defineStrategy<"group", FoamOptions>({
    step: "group",
    name: "foam",
    describe: "Groups of equal size with round shapes, as the cells of a foam (NAT-033). Two groups swap a pair of nodes when the swap brings the nodes nearer to their centers.",
    defaults: { ...FOAM_DEFAULTS },
    schema: FOAM_SCHEMA,
    run: (graph, o) => foamGroups(graph, o),
  }),
  sorting: defineStrategy<"group", SortingOptions>({
    step: "group",
    name: "sorting",
    describe: "The nodes sort into groups as cells sort into tissues (NAT-039). A node takes the group of a neighbour when that keeps more edges and more neighbours inside a group.",
    defaults: { ...SORTING_DEFAULTS },
    schema: SORTING_SCHEMA,
    maxNodes: 2000,
    run: (graph, o) => sortingGroups(graph, o),
  }),
  drainage: defineStrategy<"highway", DrainageOptions>({
    step: "highway",
    name: "drainage",
    describe: "The edges of a node drain through the corner graph as a river basin does (NAT-011). A channel costs less for each edge when more edges share it, so the flows merge into trunks.",
    defaults: { ...DRAINAGE_DEFAULTS },
    schema: DRAINAGE_SCHEMA,
    maxNodes: 10_000,
    run: (input, o) => drainagePlan(input, o),
  }),
  branched: defineStrategy<"highway", BranchedOptions>({
    step: "highway",
    name: "branched",
    describe: "The edges of a node merge into Y junctions (NAT-012). The cost of a way grows slower than its load, and each junction is the point where the pulls of its links balance.",
    defaults: { ...BRANCHED_DEFAULTS },
    schema: BRANCHED_SCHEMA,
    maxNodes: 10_000,
    run: (input, o) => branchedPlan(input, o),
  }),
  vascular: defineStrategy<"highway", VascularOptions>({
    step: "highway",
    name: "vascular",
    describe: "The tree of a node grows one target at a time, as the arteries of an organ do (NAT-014). Each target joins the segment where the new split adds the least volume.",
    defaults: { ...VASCULAR_DEFAULTS },
    schema: VASCULAR_SCHEMA,
    maxNodes: 10_000,
    run: (input, o) => vascularPlan(input, o),
  }),
  colonies: defineStrategy<"highway", ColonyOptions>({
    step: "highway",
    name: "colonies",
    describe: "The targets of a node pull a tree toward them in small steps, as the veins of a leaf grow (NAT-015). A target joins the tree when a point of the tree comes near it.",
    defaults: { ...COLONY_DEFAULTS },
    schema: COLONY_SCHEMA,
    maxNodes: 10_000,
    run: (input, o) => colonyPlan(input, o),
  }),
  frontier: defineStrategy<"levels", FrontierOptions>({
    step: "levels",
    name: "frontier",
    describe: "Each zoom level has a budget of items and links (WILD-013). The groups that show the most edges and nodes for each new element open first.",
    defaults: { ...FRONTIER_DEFAULTS },
    schema: FRONTIER_SCHEMA,
    run: (input, o) => frontierLevels(input, o),
  }),
  ladder: defineStrategy<"levels", LadderOptions>({
    step: "levels",
    name: "ladder",
    describe: "A dynamic program picks the item counts of the zoom levels (WILD-011). Each step is near one ratio, and few levels go over the budget.",
    defaults: { ...LADDER_DEFAULTS },
    schema: LADDER_SCHEMA,
    run: (input, o) => ladderLevels(input, o),
  }),
  fill: defineStrategy<"room", FillOptions>({
    step: "room",
    name: "fill",
    describe: "The board grows by a given share, and the room goes to the gaps as water fills basins (WILD-017). The shortfall goes to the gaps where it costs the least.",
    defaults: { ...FILL_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, passes, bends, ...FILL_OWN_SCHEMA } as Strategy<"room", FillOptions>["schema"] & object,
    run: (input, o) => fillRoom(input.items, input.links, o),
  }),
  remodel: defineStrategy<"room", RemodelOptions>({
    step: "room",
    name: "remodel",
    describe: "The board gets a fixed extra area (NAT-042). In each pass, the gaps with the most lanes for their width grow, and the other gaps shrink.",
    defaults: { ...REMODEL_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, ...REMODEL_OWN_SCHEMA } as Strategy<"room", RemodelOptions>["schema"] & object,
    run: (input, o) => remodelRoom(input.items, input.links, o),
  }),
  springs: defineStrategy<"room", RoomSpringOptions>({
    step: "room",
    name: "springs",
    describe: "Each gap is a spring that pushes for the room of its lanes, and one spring on each axis pulls the board together (RULE-055). The gaps with many lanes grow the most.",
    defaults: { ...ROOM_SPRING_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, passes, bends, ...ROOM_SPRING_OWN_SCHEMA } as Strategy<"room", RoomSpringOptions>["schema"] & object,
    run: (input, o) => springRoom(input.items, input.links, o),
  }),
});

/** The operators of `catalogOperators`, as a list in the order of the steps. */
export const CATALOG_OPERATORS: readonly AnyStrategy[] = Object.freeze(Object.values(catalogOperators)) as readonly AnyStrategy[];

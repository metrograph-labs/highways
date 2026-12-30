/**
 * The operators from the catalog of ideas that have code and tests, and no recorded numbers yet. A caller reaches each one by its key, for example `plugs/golden`.
 * They are not in `STRATEGIES`, so the space of the strategies, its counts and its default routes stay the same. An operator moves there after its screen.
 */
import { PEGS_DEFAULTS, PEGS_SCHEMA, pegsCurve, type PegsStrategyOptions } from "../curves/pegs/index.ts";
import { GLIDE_DEFAULTS, GLIDE_SCHEMA, glideCurve, type GlideOptions } from "../curves/glide/index.ts";
import { OPTICAL_DEFAULTS, OPTICAL_SCHEMA, opticalCurve, type OpticalOptions } from "../curves/optical/index.ts";
import { RIVER_DEFAULTS, RIVER_SCHEMA, riverCurve, type RiverOptions } from "../curves/river/index.ts";
import { PICK_DEFAULTS, PICK_SCHEMA, pickCurve, type PickStrategyOptions } from "../curves/pick/index.ts";
import { ROD_DEFAULTS, ROD_SCHEMA, rodCurve, type RodStrategyOptions } from "../curves/rod/index.ts";
import { SCHEMATIC_DEFAULTS, SCHEMATIC_SCHEMA, schematicCurve, type SchematicStrategyOptions } from "../curves/schematic/index.ts";
import { CORRIDOR_GROUP_DEFAULTS, CORRIDOR_GROUP_SCHEMA, corridorGroups, type CorridorGroupOptions } from "../groups/corridors/index.ts";
import { CRACK_DEFAULTS, CRACK_SCHEMA, crackGroups, type CrackOptions } from "../groups/cracks/index.ts";
import { foamGroups, FOAM_DEFAULTS, FOAM_SCHEMA, type FoamOptions } from "../groups/foam/index.ts";
import { LINE_GROUP_DEFAULTS, LINE_GROUP_SCHEMA, lineGroups, type LineGroupOptions } from "../groups/lines/index.ts";
import { SORTING_DEFAULTS, SORTING_SCHEMA, sortingGroups, type SortingOptions } from "../groups/sorting/index.ts";
import { VOTE_DEFAULTS, VOTE_SCHEMA, voteGroups, type VoteOptions } from "../groups/vote/index.ts";
import { INCUMBENT_DEFAULTS, INCUMBENT_SCHEMA, incumbentGroups, type IncumbentOptions } from "../groups/incumbent/index.ts";
import { SPOT_DEFAULTS, SPOT_SCHEMA, spotGroups, type SpotOptions } from "../groups/spots/index.ts";
import { BRANCHED_DEFAULTS, BRANCHED_SCHEMA, branchedPlan, type BranchedOptions } from "../highways/branched/index.ts";
import { COLONY_DEFAULTS, COLONY_SCHEMA, colonyPlan, type ColonyOptions } from "../highways/colonies/index.ts";
import { DRAINAGE_DEFAULTS, DRAINAGE_SCHEMA, drainagePlan, type DrainageOptions } from "../highways/drainage/index.ts";
import { VASCULAR_DEFAULTS, VASCULAR_SCHEMA, vascularPlan, type VascularOptions } from "../highways/vascular/index.ts";
import { ANCHOR_DEFAULTS, ANCHOR_SCHEMA, anchorLevels, type AnchorOptions } from "../levels/anchor/index.ts";
import { GATE_DEFAULTS, GATE_SCHEMA, gateLevels, type GateOptions } from "../levels/gate/index.ts";
import { FOLLOW_DEFAULTS, FOLLOW_SCHEMA, followLevels, type FollowLevelOptions } from "../levels/follow/index.ts";
import { FRONTIER_DEFAULTS, FRONTIER_SCHEMA, frontierLevels, type FrontierOptions } from "../levels/frontier/index.ts";
import { LADDER_DEFAULTS, LADDER_SCHEMA, ladderLevels, type LadderOptions } from "../levels/ladder/index.ts";
import { MEDOID_DEFAULTS, MEDOID_SCHEMA, medoidLevels, type MedoidOptions } from "../levels/medoid/index.ts";
import { SIMPLIFY_DEFAULTS, SIMPLIFY_SCHEMA, simplifyLevels, type SimplifyOptions } from "../levels/simplify/index.ts";
import { HUB_SPRING_DEFAULTS, HUB_SPRING_SCHEMA, hubSpringGroups, type HubSpringOptions } from "../groups/hub-springs/index.ts";
import { DIVIDED_PLUG_DEFAULTS, DIVIDED_PLUG_SCHEMA, dividedEnds, type DividedPlugOptions } from "../plugs/divided/index.ts";
import { dividedLevels, LINK_DIVIDED_DEFAULTS, LINK_DIVIDED_SCHEMA, type LinkDividedOptions } from "../levels/divided/index.ts";
import { LINK_NUDGE_DEFAULTS, LINK_NUDGE_SCHEMA, nudgeLevels, type LinkNudgeOptions } from "../levels/nudge/index.ts";
import { LINK_REPEL_DEFAULTS, LINK_REPEL_SCHEMA, repelLevels, type LinkRepelOptions } from "../levels/repel/index.ts";
import { bestResponseStrategy, type BestResponseOptions } from "../routers/best-response/index.ts";
import { energyStrategy, type EnergyOptions } from "../routers/energy/index.ts";
import { multilevelStrategy, type MultilevelOptions } from "../routers/multilevel/index.ts";
import { skeletonStrategy, type SkeletonOptions } from "../routers/skeleton/index.ts";
import { DIAGONAL_DEFAULTS, DIAGONAL_SCHEMA, diagonalEnds, type DiagonalOptions } from "../plugs/diagonal/index.ts";
import { GOLDEN_DEFAULTS, GOLDEN_SCHEMA, goldenEnds, type GoldenOptions } from "../plugs/golden/index.ts";
import { SPILL_DEFAULTS, SPILL_SCHEMA, spillEnds, type SpillOptions } from "../plugs/spill/index.ts";
import { DESIRE_DEFAULTS, DESIRE_OWN_SCHEMA, desireRoom, type DesireOptions } from "../room/desire/index.ts";
import { FILL_DEFAULTS, FILL_OWN_SCHEMA, fillRoom, type FillOptions } from "../room/fill/index.ts";
import { BADGE_DEFAULTS, BADGE_OWN_SCHEMA, badgeRoom, type BadgeRoomOptions } from "../room/badges/index.ts";
import { MARKET_DEFAULTS, MARKET_OWN_SCHEMA, marketRoom, type MarketOptions } from "../room/market/index.ts";
import { PRICES_DEFAULTS, PRICES_OWN_SCHEMA, pricesRoom, type PricesOptions } from "../room/prices/index.ts";
import { REMODEL_DEFAULTS, REMODEL_OWN_SCHEMA, remodelRoom, type RemodelOptions } from "../room/remodel/index.ts";
import { RUDY_DEFAULTS, RUDY_OWN_SCHEMA, rudyRoom, type RudyOptions } from "../room/rudy/index.ts";
import { SANDPILE_DEFAULTS, SANDPILE_OWN_SCHEMA, sandpileRoom, type SandpileOptions } from "../room/sandpile/index.ts";
import { ROOM_SPRING_DEFAULTS, ROOM_SPRING_OWN_SCHEMA, springRoom, type RoomSpringOptions } from "../room/springs/index.ts";
import { SQUEEZE_DEFAULTS, SQUEEZE_OWN_SCHEMA, squeezeRoom, type SqueezeOptions } from "../room/squeeze/index.ts";
import { DISPLACE_DEFAULTS, DISPLACE_OWN_SCHEMA, displaceRoom, type DisplaceOptions } from "../room/displace/index.ts";
import { SEAM_ROOM_DEFAULTS, SEAM_OWN_SCHEMA, seamRoom, type SeamRoomOptions } from "../room/seams/index.ts";
import { GUSSET_DEFAULTS, GUSSET_OWN_SCHEMA, gussetRoom, type GussetOptions } from "../room/gusset/index.ts";
import { stressStrategy, type StressOptions } from "../routers/stress/index.ts";
import { xpbdStrategy, type XpbdOptions } from "../routers/xpbd/index.ts";
import { defineStrategy, type AnyStrategy, type CurveInput, type Strategy } from "./model.ts";
import { ROOM_SCHEMA } from "./schemas.ts";

const { gutter, spacing, router, lanes, snap, passes, bends, maxGrowth } = ROOM_SCHEMA;

/** This function gives the context of a route: the normals of its plugs and the free space of the board. A field that is not there stays out. */
function curveContext({ startNormal, endNormal, space }: CurveInput): Pick<CurveInput, "startNormal" | "endNormal" | "space"> {
  return { ...(startNormal ? { startNormal } : {}), ...(endNormal ? { endNormal } : {}), ...(space ? { space } : {}) };
}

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
  readonly rudy: Strategy<"room", RudyOptions>;
  readonly desire: Strategy<"room", DesireOptions>;
  readonly sandpile: Strategy<"room", SandpileOptions>;
  readonly prices: Strategy<"room", PricesOptions>;
  readonly schematic: Strategy<"curve", SchematicStrategyOptions>;
  readonly pegs: Strategy<"curve", PegsStrategyOptions>;
  readonly rod: Strategy<"curve", RodStrategyOptions>;
  readonly pick: Strategy<"curve", PickStrategyOptions>;
  readonly vote: Strategy<"group", VoteOptions>;
  readonly corridors: Strategy<"group", CorridorGroupOptions>;
  readonly diagonal: Strategy<"plugs", DiagonalOptions>;
  readonly simplify: Strategy<"levels", SimplifyOptions>;
  readonly medoid: Strategy<"levels", MedoidOptions>;
  readonly springs: Strategy<"room", RoomSpringOptions>;
  readonly squeeze: Strategy<"room", SqueezeOptions>;
  readonly displace: Strategy<"room", DisplaceOptions>;
  readonly seams: Strategy<"room", SeamRoomOptions>;
  readonly gusset: Strategy<"room", GussetOptions>;
  readonly cracks: Strategy<"group", CrackOptions>;
  readonly anchor: Strategy<"levels", AnchorOptions>;
  readonly gate: Strategy<"levels", GateOptions>;
  readonly follow: Strategy<"levels", FollowLevelOptions>;
  readonly spots: Strategy<"group", SpotOptions>;
  readonly incumbent: Strategy<"group", IncumbentOptions>;
  readonly glide: Strategy<"curve", GlideOptions>;
  readonly optical: Strategy<"curve", OpticalOptions>;
  readonly market: Strategy<"room", MarketOptions>;
  readonly badges: Strategy<"room", BadgeRoomOptions>;
  readonly river: Strategy<"curve", RiverOptions>;
  readonly multilevel: Strategy<"router", MultilevelOptions>;
  readonly skeleton: Strategy<"router", SkeletonOptions>;
  readonly hubSprings: Strategy<"group", Required<HubSpringOptions>>;
  readonly divided: Strategy<"plugs", DividedPlugOptions>;
  readonly repel: Strategy<"levels", LinkRepelOptions>;
  readonly nudge: Strategy<"levels", LinkNudgeOptions>;
  readonly dividedLinks: Strategy<"levels", LinkDividedOptions>;
  readonly energy: Strategy<"router", EnergyOptions>;
  readonly xpbd: Strategy<"router", XpbdOptions>;
  readonly bestResponse: Strategy<"router", BestResponseOptions>;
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
  rudy: defineStrategy<"room", RudyOptions>({
    step: "room",
    name: "rudy",
    describe: "The demand of a gap comes from an even wire density over the box of each link, with no route (EDA-018).",
    defaults: { ...RUDY_DEFAULTS },
    schema: { gutter, spacing, lanes, snap, ...RUDY_OWN_SCHEMA } as Strategy<"room", RudyOptions>["schema"] & object,
    run: (input, o) => rudyRoom(input.items, input.links, o),
  }),
  desire: defineStrategy<"room", DesireOptions>({
    step: "room",
    name: "desire",
    describe: "The gaps on the straight lines of the edges with a long detour open first, inside an area budget (NAT-006).",
    defaults: { ...DESIRE_DEFAULTS },
    schema: { gutter, spacing, router, snap, ...DESIRE_OWN_SCHEMA } as Strategy<"room", DesireOptions>["schema"] & object,
    run: (input, o) => desireRoom(input.items, input.links, o),
  }),
  sandpile: defineStrategy<"room", SandpileOptions>({
    step: "room",
    name: "sandpile",
    describe: "The lanes of a gap are grains of sand (RULE-033). A place with too many lanes topples, and its lanes go to the gaps next to it.",
    defaults: { ...SANDPILE_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, ...SANDPILE_OWN_SCHEMA } as Strategy<"room", SandpileOptions>["schema"] & object,
    run: (input, o) => sandpileRoom(input.items, input.links, o),
  }),
  prices: defineStrategy<"room", PricesOptions>({
    step: "room",
    name: "prices",
    describe: "The price of a gap is the share of its lanes that do not fit (EDA-051). The gaps with the highest price open first, until the area is spent.",
    defaults: { ...PRICES_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, ...PRICES_OWN_SCHEMA } as Strategy<"room", PricesOptions>["schema"] & object,
    run: (input, o) => pricesRoom(input.items, input.links, o),
  }),
  schematic: defineStrategy<"curve", SchematicStrategyOptions>({
    step: "curve",
    name: "schematic",
    describe: "A path with few directions and few legs, as a line of a metro map (EDA-027). A dynamic program puts each stretch of the route on one line.",
    defaults: { ...SCHEMATIC_DEFAULTS },
    schema: SCHEMATIC_SCHEMA,
    run: (input, o) => schematicCurve(input.points, { ...o, ...curveContext(input) }),
  }),
  pegs: defineStrategy<"curve", PegsStrategyOptions>({
    step: "curve",
    name: "pegs",
    curveRules: { g1: true },
    describe: "A rubber band around round pegs (EDA-024). Straight tangents and circle arcs go around the box corners that the route passes.",
    defaults: { ...PEGS_DEFAULTS },
    schema: PEGS_SCHEMA,
    run: (input, o) => pegsCurve(input.points, { ...o, ...curveContext(input) }),
  }),
  rod: defineStrategy<"curve", RodStrategyOptions>({
    step: "curve",
    name: "rod",
    curveRules: { g1: true, normals: true },
    describe: "An elastic rod (RULE-007). The bending energy spreads each sharp turn over the samples near it, and a projection keeps the clearance.",
    defaults: { ...ROD_DEFAULTS },
    schema: ROD_SCHEMA,
    run: (input, o) => rodCurve(input.points, { ...o, ...curveContext(input) }),
  }),
  pick: defineStrategy<"curve", PickStrategyOptions>({
    step: "curve",
    name: "pick",
    curveRules: { g1: true },
    describe: "Each route tries the curves arc, smooth, clothoid and spline, and a score of the curve measures picks the best one (WILD-044).",
    defaults: { ...PICK_DEFAULTS },
    schema: PICK_SCHEMA,
    run: (input, o) => pickCurve(input.points, { ...o, ...curveContext(input) }),
  }),
  vote: defineStrategy<"group", VoteOptions>({
    step: "group",
    name: "vote",
    describe: "The rules quadtree, kd, cut and keys vote (WILD-009). Two neighbours merge early when most rules put them in one group.",
    defaults: { ...VOTE_DEFAULTS },
    schema: VOTE_SCHEMA,
    run: (graph, o) => voteGroups(graph, o),
  }),
  corridors: defineStrategy<"group", CorridorGroupOptions>({
    step: "group",
    name: "corridors",
    describe: "Two nodes are similar when their edges use the same corridors of the board (WILD-007). Similar neighbours merge from the bottom up.",
    defaults: { ...CORRIDOR_GROUP_DEFAULTS },
    schema: CORRIDOR_GROUP_SCHEMA,
    maxNodes: 2000,
    run: (graph, o) => corridorGroups(graph, o),
  }),
  diagonal: defineStrategy<"plugs", DiagonalOptions>({
    step: "plugs",
    name: "diagonal",
    describe: "A box also has a plug at each of its four corners, with a diagonal normal (WILD-006). An edge near 45 degrees leaves from a corner.",
    defaults: { ...DIAGONAL_DEFAULTS },
    schema: DIAGONAL_SCHEMA,
    run: (input, o) => diagonalEnds(input, o),
  }),
  simplify: defineStrategy<"levels", SimplifyOptions>({
    step: "levels",
    name: "simplify",
    describe: "The links of a far level lose their small steps (EDA-037). A point stays when its removal changes the side of a box or a link.",
    defaults: { ...SIMPLIFY_DEFAULTS },
    schema: SIMPLIFY_SCHEMA,
    run: (input, o) => simplifyLevels(input, o),
  }),
  medoid: defineStrategy<"levels", MedoidOptions>({
    step: "levels",
    name: "medoid",
    describe: "A link of a far level follows the most central route of its edges (WILD-012). The far view then agrees with the near view. The option `most` keeps this to the links of few edges (EDA-014).",
    defaults: { ...MEDOID_DEFAULTS },
    schema: MEDOID_SCHEMA,
    run: (input, o) => medoidLevels(input, o),
  }),
  springs: defineStrategy<"room", RoomSpringOptions>({
    step: "room",
    name: "springs",
    describe: "Each gap is a spring that pushes for the room of its lanes, and one spring on each axis pulls the board together (RULE-055). The gaps with many lanes grow the most.",
    defaults: { ...ROOM_SPRING_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, passes, bends, ...ROOM_SPRING_OWN_SCHEMA } as Strategy<"room", RoomSpringOptions>["schema"] & object,
    run: (input, o) => springRoom(input.items, input.links, o),
  }),
  squeeze: defineStrategy<"room", SqueezeOptions>({
    step: "room",
    name: "squeeze",
    describe: "The lanes of a gap move closer before the gap opens (WILD-019). A gap opens only for the lanes that do not fit at the least spacing.",
    defaults: { ...SQUEEZE_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, maxGrowth, ...SQUEEZE_OWN_SCHEMA } as Strategy<"room", SqueezeOptions>["schema"] & object,
    maxNodes: 2000,
    run: (input, o) => squeezeRoom(input.items, input.links, o),
  }),
  displace: defineStrategy<"room", DisplaceOptions>({
    step: "room",
    name: "displace",
    describe: "No gap opens as a whole (EDA-039). Each box moves by the least distance that gives the lanes their room.",
    defaults: { ...DISPLACE_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, ...DISPLACE_OWN_SCHEMA } as Strategy<"room", DisplaceOptions>["schema"] & object,
    maxNodes: 2000,
    run: (input, o) => displaceRoom(input.items, input.links, o),
  }),
  seams: defineStrategy<"room", SeamRoomOptions>({
    step: "room",
    name: "seams",
    describe: "Width goes in along a path across the board (WILD-020). The path goes through the most crowded channels and through no box.",
    defaults: { ...SEAM_ROOM_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, ...SEAM_OWN_SCHEMA } as Strategy<"room", SeamRoomOptions>["schema"] & object,
    maxNodes: 1000,
    run: (input, o) => seamRoom(input.items, input.links, o),
  }),
  gusset: defineStrategy<"room", GussetOptions>({
    step: "room",
    name: "gusset",
    describe: "A gap opens only near the place that needs the width (WILD-021). The shift of the other boxes fades along the gap.",
    defaults: { ...GUSSET_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, ...GUSSET_OWN_SCHEMA } as Strategy<"room", GussetOptions>["schema"] & object,
    maxNodes: 2000,
    run: (input, o) => gussetRoom(input.items, input.links, o),
  }),
  cracks: defineStrategy<"group", CrackOptions>({
    step: "group",
    name: "cracks",
    describe: "Each split follows a crack through the gaps between the boxes (NAT-029). The crack can bend around a group that a straight line cuts.",
    defaults: { ...CRACK_DEFAULTS },
    schema: CRACK_SCHEMA,
    maxNodes: 2000,
    run: (graph, o) => crackGroups(graph, o),
  }),
  anchor: defineStrategy<"levels", AnchorOptions>({
    step: "levels",
    name: "anchor",
    describe: "Each link of a level stays near the link of the level before it (RULE-045). The links then move less when the reader zooms.",
    defaults: { ...ANCHOR_DEFAULTS },
    schema: ANCHOR_SCHEMA,
    run: (input, o) => anchorLevels(input, o),
  }),
  gate: defineStrategy<"levels", GateOptions>({
    step: "levels",
    name: "gate",
    describe: "Each link keeps the sides of the link of the level before it, or of the drawing before an edit (RULE-053). It changes them only when the new way wins by a margin.",
    defaults: { ...GATE_DEFAULTS },
    schema: GATE_SCHEMA,
    run: (input, o) => gateLevels(input, o),
  }),
  follow: defineStrategy<"levels", FollowLevelOptions>({
    step: "levels",
    name: "follow",
    describe:
      "The search of each link reads the ways of another level: the link of its parents (NAT-049, EDA-049), the routes of its edges, or both in one cycle (RULE-024). A leg outside those ways costs more.",
    defaults: { ...FOLLOW_DEFAULTS },
    schema: FOLLOW_SCHEMA,
    run: (input, o) => followLevels(input, o),
  }),
  spots: defineStrategy<"group", SpotOptions>({
    step: "group",
    name: "spots",
    describe: "A reaction with a short range of growth and a long range of brake makes spots at an even spacing (NAT-040). The spots are the hubs, and each node goes to the nearest one.",
    defaults: { ...SPOT_DEFAULTS },
    schema: SPOT_SCHEMA,
    maxNodes: 2000,
    run: (graph, o) => spotGroups(graph, o),
  }),
  incumbent: defineStrategy<"group", IncumbentOptions>({
    step: "group",
    name: "incumbent",
    describe: "Each node picks the neighbour group with the best payoff (WILD-010): its edges into the group, minus a cost for a large group. The group of the node before an edit pays a bonus, so a small edit changes few groups.",
    defaults: { ...INCUMBENT_DEFAULTS },
    schema: INCUMBENT_SCHEMA,
    maxNodes: 2000,
    run: (graph, o) => incumbentGroups(graph, o),
  }),
  glide: defineStrategy<"curve", GlideOptions>({
    step: "curve",
    name: "glide",
    curveRules: { g1: true },
    describe: "The lanes of a bundle bend as with `highway`, and a lane that joins or leaves glides over a length that grows with its shift (WILD-041).",
    defaults: { ...GLIDE_DEFAULTS },
    schema: GLIDE_SCHEMA,
    run: (input, o) => glideCurve(input, o),
  }),
  optical: defineStrategy<"curve", OpticalOptions>({
    step: "curve",
    name: "optical",
    curveRules: { g1: true },
    describe: "The lanes of a bundle bend as with `highway`, and they are a little farther apart at the middle of a tight bend (WILD-043).",
    defaults: { ...OPTICAL_DEFAULTS },
    schema: OPTICAL_SCHEMA,
    run: (input, o) => opticalCurve(input, o),
  }),
  market: defineStrategy<"room", MarketOptions>({
    step: "room",
    name: "market",
    describe: "A gap sells width at a price, and the links with a cheap detour leave the full gaps (WILD-018). The board opens for the lanes that stay.",
    defaults: { ...MARKET_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, ...MARKET_OWN_SCHEMA } as Strategy<"room", MarketOptions>["schema"] & object,
    run: (input, o) => marketRoom(input.items, input.links, o),
  }),
  badges: defineStrategy<"room", BadgeRoomOptions>({
    step: "room",
    name: "badges",
    describe: "Each shared line gets a free place for its count badge (EDA-042). A line with no free place opens its gap to the size of a badge.",
    defaults: { ...BADGE_DEFAULTS },
    schema: { gutter, spacing, router, lanes, snap, maxGrowth, ...BADGE_OWN_SCHEMA } as Strategy<"room", BadgeRoomOptions>["schema"] & object,
    run: (input, o) => badgeRoom(input.items, input.links, o),
  }),
  river: defineStrategy<"curve", RiverOptions>({
    step: "curve",
    name: "river",
    curveRules: { g1: true },
    describe: "The lanes of a bundle bend as with `highway`. The lanes that go on to the next bundle in the same order shift as a river, and they keep their distance (EDA-016).",
    defaults: { ...RIVER_DEFAULTS },
    schema: RIVER_SCHEMA,
    run: (input, o) => riverCurve(input, o),
  }),
  multilevel: multilevelStrategy,
  skeleton: skeletonStrategy,
  hubSprings: defineStrategy<"group", Required<HubSpringOptions>>({
    step: "group",
    name: "hub-springs",
    describe: "Springs pull the hub of each section to its boxes and to the far ends of the edges that leave it, and the hubs push each other apart (RULE-056). The sections are those of `quadtree`.",
    defaults: { ...HUB_SPRING_DEFAULTS },
    schema: HUB_SPRING_SCHEMA,
    run: (graph, o) => hubSpringGroups(graph, o),
  }),
  divided: defineStrategy<"plugs", DividedPlugOptions>({
    step: "plugs",
    name: "divided",
    describe: "The edges that leave a box and the edges that come in use two halves of a side, as the two directions of a road (RULE-057). Each plug moves the least distance from its facing place.",
    defaults: { ...DIVIDED_PLUG_DEFAULTS },
    schema: DIVIDED_PLUG_SCHEMA,
    run: (input, o) => dividedEnds(input, o),
  }),
  repel: defineStrategy<"levels", LinkRepelOptions>({
    step: "levels",
    name: "repel",
    describe: "The groups of a level push its links, the links push each other, and springs keep them smooth (RULE-060). The items and the ends of the links are those of `depths`.",
    defaults: { ...LINK_REPEL_DEFAULTS },
    schema: LINK_REPEL_SCHEMA,
    run: (input, o) => repelLevels(input, o),
  }),
  nudge: defineStrategy<"levels", LinkNudgeOptions>({
    step: "levels",
    name: "nudge",
    describe: "The parallel legs of the links of a level push each other to even gaps (RULE-061). The items and the ends of the links are those of `depths`.",
    defaults: { ...LINK_NUDGE_DEFAULTS },
    schema: LINK_NUDGE_SCHEMA,
    run: (input, o) => nudgeLevels(input, o),
  }),
  dividedLinks: defineStrategy<"levels", LinkDividedOptions>({
    step: "levels",
    name: "divided",
    describe: "The two links of a pair of groups, one for each direction, become the two sides of a road (RULE-062). The items and the ends of the links are those of `depths`.",
    defaults: { ...LINK_DIVIDED_DEFAULTS },
    schema: LINK_DIVIDED_SCHEMA,
    run: (input, o) => dividedLevels(input, o),
  }),
  energy: energyStrategy,
  xpbd: xpbdStrategy,
  bestResponse: bestResponseStrategy,
});

/** The operators of `catalogOperators`, as a list in the order of the steps. */
export const CATALOG_OPERATORS: readonly AnyStrategy[] = Object.freeze(Object.values(catalogOperators)) as readonly AnyStrategy[];

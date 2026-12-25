// The operators from the catalog of ideas that have no recorded numbers, against the built-in strategies of their steps.
// Start: `pnpm screen --step plugs --strategy facing,spread,assign --module scripts/screens/catalog-operators.ts --set screen-v1 --activation all`.
// The steps `group` (`--strategy quadtree,kd,cut`), `levels` (`--strategy depths`), `curve` (`--strategy arc,smooth`) and `whole` (`--strategy pipeline`) start the same way.
//
// The predictions of the second wave of 13 operators, from before its first run. The keep rule of each idea is the field `screen` of its record.
// - room-rudy: the area (M1) is at most 10% above room-routes, and more lanes stay in a box (M4). Its ranks agree less with the routes than the rule asks (0.8).
// - room-desire: the detour q95 (R5) is 5% lower than with room-routes.
// - room-sandpile: M4 is lower than with room-routes, because the lanes spread over the gaps.
// - room-prices: M4 is lower than with room-fill at the same area.
// - schematic: the bends (R3) fall by 30% against arc, and the distance from the route (C8) stays small.
// - pegs: the length rises by 1% or less against arc, with no curve through a box (C7).
// - rod: the bending (C3) falls by 20% against smooth, with no curve through a box (C7).
// - pick: the median of C3 is near the best single curve type, and C8 is lower than with spline.
// - vote: the share of the cut edges (G2) is at most the median of quadtree, kd and cut.
// - corridors: G2 is lower than with cut on 6 boards or more.
// - diagonal: the angle of the plugs (R4) falls by 10%, and the tight share (R8) does not rise.
// - simplify: the level links through a box (Z3) do not rise.
// - medoid: the link agreement (Z9) falls by 50% against depths, and Z3 does not rise.
//
// The predictions of the third wave of 2 operators, from before its first run.
// - cracks: the share of the cut edges (G2) is lower than with cut on 8 of 14 boards or more, and the overlaps of the groups (G5) rise.
// - anchor: the level links through a box (Z3) do not rise, and the link agreement (Z9) rises by 5% or less against depths.
//
// The prediction of the operator spots, from before its first run.
// - spots: the share of the cut edges (G2) is higher than with cut on 8 of 14 boards or more, and the overlaps of the groups (G5) fall.
//
// The predictions of the four room operators of the fourth wave, from before their first run. Their reads on the packed grid board came first.
// - room-squeeze: the area (M1) is at most that of room-routes, and the route separation (R12) stays within 0.05.
// - room-displace: the mean move of the boxes (M3) falls by 30% or more against room-routes, and M1 does not rise.
// - room-seams: no lane goes through a box (M4), and M3 is lower than with room-routes. The order faults (M2) rise, because a seam bends around a box.
// - room-gusset: M3 is lower than with room-routes, and M2 rises, because the shift fades along a gap.
//
// The prediction of the operator incumbent, from before its first run. The screen starts it with no old groups.
// - incumbent: the share of the cut edges (G2) is lower than with cut on 8 of 14 boards or more, and the overlaps of the groups (G5) rise.
//   With the old groups, the group stability (G9) after one move of a node is 0.95 or more on small-clustered and mid-clustered. The test `src/groups/incumbent` reads it.
//
// The predictions of the curves glide and optical, from before their first run. The screen draws one line for each edge, so `benchHighways` reads them on lanes.
// - glide: on case-many-groups with the router shared-all, the median peak curvature of the S curves is 50% lower than with the curve highway or more.
//   The largest peak does not fall by 50%, because the tightest S curve is on a leg with no room for a longer one. The crossings in a bundle do not rise.
// - optical: the distance between two lanes at the middle of a bend rises, and no more lanes go below the smallest radius. The ink too near to a parallel lane (R12) falls by less than 5%.
//
// The prediction of the room operator market, from before its first read of M4, R5 and R12. The area on the packed grid board was known: 6% below routes.
// - room-market: the area (M1) is at most that of room-routes on each board. No lane goes through a box (M4), and the detour q95 (R5) rises by less than 5%.
//   The route separation (R12) rises, because the router after the room does not see the prices. So a part of the links goes back to a gap that did not open for them.
//
// The predictions of the room operator badges and of `placeBadges`, from before their first run.
// - room-badges: the area (M1) is at most 2% above room-routes on the case boards, and fewer lines have no place for a badge.
// - placeBadges, on the segments of the routers sections and shared-all on the case boards, with badges of 16 units: the badges over a box or a badge are 0 by its rule.
//   A badge at half of the length covers a box or a badge on more than half of the lines. Of the lines, 20% or fewer have no free place, the most of them on the short segments of the junctions.
//
// The prediction of the curve river, from before its first run. `benchHighways` reads it on lanes, with `measureMerges` for the ends of the bundles.
// - river: on case-many-groups with the router shared-all, the samples at the merges with less than 95% of the gap of their pair fall by 50% or more against the curve highway.
//   No route changes, so the crossings of the routes (R1) stay. The lanes of a bundle do not cross, and no lane goes through a box.
//   More arcs come near to the smallest radius, because the inner lane of a river has a smaller radius than its middle.
//
// The rule of the level operator gate, from its record. The first local read came before this text, so the text holds the read. The screen starts it with no old drawing.
// - gate: the level links through a box (Z3) do not rise against depths, and the link agreement (Z9) changes by 1% or less.
//   With the old levels, the record asks for 50% fewer links with a new side after one move of a box. The local read gave 30%.
//
// The rule of the level operator follow, from the records of its ideas. The local read `scripts/data/level-ideas` came before this text, so the text holds the read.
// - follow: the level links through a box (Z3) do not rise against depths, and the links are shorter. The link agreement (Z9) falls by 5% to 7%.
//   The records ask for a fall of 20% (EDA-049) and of 30% (NAT-049, RULE-024). The local read does not give that.
//
// The step `router` (`--strategy shared,springs`), and the steps `group` (`--strategy quadtree,kd,cut`), `levels` (`--strategy depths`) and `whole` (`--strategy pipeline`) start the same way.
// The screen has no step `room`, so each room strategy runs in the whole strategy `pipeline`. The arms share one growth of each axis: the area 1.25.
import { STRATEGIES } from "../../src/strategies/builtins.ts";
import { defineStrategy, getStrategy, type AnyStrategy, type Strategy } from "../../src/strategies/model.ts";
import { CATALOG_OPERATORS, catalogOperators } from "../../src/strategies/unscreened.ts";
import type { PipelineOptions } from "../../src/whole/pipeline/index.ts";

/** The growth of each axis that gives the area 1.25. */
const GROWTH = Math.sqrt(1.25) - 1;

const pipeline = getStrategy(STRATEGIES, "whole", "pipeline") as Strategy<"whole", PipelineOptions>;

/** This function gives the whole strategy `pipeline` with one room strategy. */
function roomArm(name: string, room: Strategy<"room", never>, roomOptions: object): AnyStrategy {
  const own = { room, roomOptions } as unknown as Partial<PipelineOptions>;
  return defineStrategy({ ...pipeline, name, describe: `${pipeline.describe} The room comes from ${room.name}.`, defaults: { ...pipeline.defaults, ...own } } as unknown as Strategy<"whole", PipelineOptions>) as unknown as AnyStrategy;
}

/** The strategies of the screen, for each step. */
export const strategies: readonly AnyStrategy[] = [
  ...CATALOG_OPERATORS.filter((s) => s.step !== "room"),
  roomArm("room-routes", getStrategy(STRATEGIES, "room", "routes") as Strategy<"room", never>, { maxGrowth: GROWTH }),
  roomArm("room-fill", catalogOperators.fill as unknown as Strategy<"room", never>, { maxGrowth: GROWTH }),
  ...(["rudy", "desire", "sandpile", "prices"] as const).map((name) => roomArm(`room-${name}`, catalogOperators[name] as unknown as Strategy<"room", never>, name === "rudy" || name === "sandpile" ? { maxGrowth: GROWTH } : { area: 1.25 })),
  roomArm("room-remodel", catalogOperators.remodel as unknown as Strategy<"room", never>, { area: 1.25 }),
  roomArm("room-squeeze", catalogOperators.squeeze as unknown as Strategy<"room", never>, { maxGrowth: GROWTH }),
  ...(["displace", "seams", "gusset"] as const).map((name) => roomArm(`room-${name}`, catalogOperators[name] as unknown as Strategy<"room", never>, { area: 1.25 })),
  // The strategy `market` has no limit of the growth. Its arm shows the area that the prices give.
  roomArm("room-market", catalogOperators.market as unknown as Strategy<"room", never>, {}),
  roomArm("room-badges", catalogOperators.badges as unknown as Strategy<"room", never>, { maxGrowth: GROWTH }),
  // The strategy `springs` has no limit of the growth, so its arms show the area that the tension gives.
  roomArm("room-springs", catalogOperators.springs as unknown as Strategy<"room", never>, {}),
  roomArm("room-springs-t4", catalogOperators.springs as unknown as Strategy<"room", never>, { tension: 4 }),
];

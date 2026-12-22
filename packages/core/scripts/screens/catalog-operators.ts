// The operators from the catalog of ideas that have no recorded numbers, against the built-in strategies of their steps.
// Start: `pnpm screen --step plugs --strategy facing,spread,assign --module scripts/screens/catalog-operators.ts --set screen-v1 --activation all`.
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
  roomArm("room-remodel", catalogOperators.remodel as unknown as Strategy<"room", never>, { area: 1.25 }),
  // The strategy `springs` has no limit of the growth, so its arms show the area that the tension gives.
  roomArm("room-springs", catalogOperators.springs as unknown as Strategy<"room", never>, {}),
  roomArm("room-springs-t4", catalogOperators.springs as unknown as Strategy<"room", never>, { tension: 4 }),
];

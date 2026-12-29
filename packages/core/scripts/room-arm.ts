// The arm of a room strategy in a screen: the screen has no step `room`, so each room strategy runs in the whole strategy `pipeline`.
// The modules `screens/catalog-operators.ts` and `screens/physical-operators.ts` use it.
import { STRATEGIES } from "../src/strategies/builtins.ts";
import { defineStrategy, getStrategy, type AnyStrategy, type Strategy } from "../src/strategies/model.ts";
import type { PipelineOptions } from "../src/whole/pipeline/index.ts";

/** The growth of each axis that gives the area 1.25. The arms of a screen share it. */
export const GROWTH = Math.sqrt(1.25) - 1;

const pipeline = getStrategy(STRATEGIES, "whole", "pipeline") as Strategy<"whole", PipelineOptions>;

/** This function gives the whole strategy `pipeline` with one room strategy. */
export function roomArm(name: string, room: Strategy<"room", never>, roomOptions: object): AnyStrategy {
  const own = { room, roomOptions } as unknown as Partial<PipelineOptions>;
  return defineStrategy({ ...pipeline, name, describe: `${pipeline.describe} The room comes from ${room.name}.`, defaults: { ...pipeline.defaults, ...own } } as unknown as Strategy<"whole", PipelineOptions>) as unknown as AnyStrategy;
}

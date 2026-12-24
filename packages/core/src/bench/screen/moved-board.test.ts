import { describe, expect, it } from "vitest";
import { STRATEGIES } from "../../strategies/builtins.ts";
import { defineStrategy, getStrategy, type Strategy } from "../../strategies/model.ts";
import { runPipeline, type PipelineOptions } from "../../whole/pipeline/index.ts";
import { laneArea, lanesThrough, openLanes } from "../measures/lanes.ts";
import { checkProperties } from "../properties.ts";
import { inputGraph } from "./forms.ts";
import { screen } from "./screen.ts";
import { screenInputs } from "./set.ts";

const pipeline = getStrategy(STRATEGIES, "whole", "pipeline") as Strategy<"whole", PipelineOptions>;
const room = getStrategy(STRATEGIES, "room", "routes") as Strategy<"room">;
const opened = defineStrategy({ ...pipeline, name: "opened", defaults: { ...pipeline.defaults, room } } as unknown as Strategy<"whole", PipelineOptions>);
const input = screenInputs().find((i) => i.id === "screen-v1/packed-grid/s0")!;
const graph = inputGraph(input);
const out = runPipeline(graph, { ...pipeline.defaults, room });

/** A room strategy moves the boxes, and the routes belong to the moved boxes. Before this rule, the screen compared them with the boxes of the input. */
describe("the measures of a whole strategy that moves the boxes", () => {
  const record = (strategy: Strategy<"whole">) => screen("whole", [strategy], { inputs: [input], baseline: false }).records.find((r) => r.strategy === strategy.name)!;
  const moved = record(opened as unknown as Strategy<"whole">);

  it("checks the hard rules on the moved boxes", () => {
    expect(moved.hard["ends-at-plugs"]).toBe(0);
    expect(moved.hard["same-twice"]).toBe(0);
    const { "same-twice": _twice, ...hard } = moved.hard;
    const breaks = checkProperties(out.graph, out.result, 1_000_000);
    for (const [rule, count] of Object.entries(hard)) expect(count, rule).toBe(breaks.filter((b) => b.rule === rule).length);
  });

  it("counts the lanes in a box on the moved boxes, and the area against the input board", () => {
    const open = openLanes(out.result);
    expect(moved.measures["route.lane.through"]).toBe(lanesThrough(out.graph, open));
    expect(moved.measures["route.through"]).toBe(moved.hard["no-pass-through"]);
    // The area is the moved board with its lanes over the input board, so it is the area of the lanes on the moved board times the growth of the board.
    expect(moved.measures["route.lane.area"]).toBeCloseTo(laneArea(out.graph, open) * laneArea(graph, { ...open, lanes: [] }, out.graph), 2);
    expect(moved.measures["route.lane.area"]!).toBeGreaterThan(1.4);
    expect(moved.measures["route.lane.area.open-gaps"]!).toBeGreaterThanOrEqual(moved.measures["route.lane.area"]! - 0.2);
  });

  it("changes no measure of a strategy that keeps the boxes", () => {
    const plain = record(pipeline as unknown as Strategy<"whole">);
    const kept = runPipeline(graph, pipeline.defaults);
    expect(kept.graph).toBe(graph);
    expect(plain.measures["route.lane.area"]).toBe(laneArea(graph, openLanes(kept.result)));
    expect(plain.measures["route.room.displacement"]).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { makeFixture, FIXTURES } from "../../fixtures.ts";
import { highwayRouterStrategy } from "../../highways/router.ts";
import { groupStrategies, highwayStrategies, plugStrategies, roomStrategies, routerStrategies } from "../../strategies/index.ts";
import { asRouter, type Strategy } from "../../strategies/index.ts";
import { runPipeline, strategyKey } from "./index.ts";

const graph = makeFixture(FIXTURES.find((f) => f.name === "small-clustered")!);
const corners = routerStrategies.corners as unknown as Strategy<"router">;
const sections = routerStrategies.sections as unknown as Strategy<"router">;

describe("the whole strategy pipeline", () => {
  it("gives the routes of its router on the same board", () => {
    const out = runPipeline(graph, { router: corners });
    expect(out.graph.nodes).toEqual(graph.nodes);
    expect(out.result).toEqual(asRouter(corners).route(graph));
  });

  it("finds the option of a router that takes a rule of a step", () => {
    expect(strategyKey(corners, "plugs")).toBe("plug");
    expect(strategyKey(corners, "group")).toBeUndefined();
    expect(strategyKey(sections, "group")).toBeDefined();
  });

  it("gives a rule only to a router that reads it", () => {
    const plugs = plugStrategies.spread as unknown as Strategy<"plugs">;
    expect(runPipeline(graph, { router: corners, plugs }).result).toEqual(asRouter(corners, { plug: plugs }).route(graph));
    const group = groupStrategies.kd as unknown as Strategy<"group">;
    expect(runPipeline(graph, { router: corners, group }).result).toEqual(asRouter(corners).route(graph));
  });

  it("lets a highway strategy take the place of the router", () => {
    const highway = highwayStrategies["shared-ways"] as unknown as Strategy<"highway">;
    const out = runPipeline(graph, { router: corners, highway });
    expect(out.result).toEqual(asRouter(highwayRouterStrategy(highway) as unknown as Strategy<"router">).route(graph));
  });

  it("opens the gaps of the board before the routes, with a room strategy", () => {
    const out = runPipeline(graph, { router: corners, room: roomStrategies.routes as unknown as Strategy<"room"> });
    expect(out.graph.nodes.map((n) => n.id)).toEqual(graph.nodes.map((n) => n.id));
    expect(out.graph.nodes.map((n) => [n.box.w, n.box.h])).toEqual(graph.nodes.map((n) => [n.box.w, n.box.h]));
    expect(out.result).toEqual(asRouter(corners).route(out.graph));
  });
});

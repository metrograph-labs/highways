import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { clustered } from "../../highways/fixtures.test-util.ts";
import type { Graph } from "../../model.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { antsRouter, antsStrategy, ANT_DEFAULTS, pheromone } from "./index.ts";

/** Two edges of one collection go past a wall. The way below the wall is much shorter than the way above it. */
const wall: Graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 40, h: 20 } },
    { id: "b", box: { x: 0, y: 60, w: 40, h: 20 } },
    { id: "c", box: { x: 500, y: 0, w: 40, h: 20 } },
    { id: "d", box: { x: 500, y: 60, w: 40, h: 20 } },
    { id: "w", box: { x: 250, y: -400, w: 40, h: 520 } },
  ],
  edges: [
    { id: "ac", source: { node: "a" }, target: { node: "c" }, data: { collection: "p" } },
    { id: "bd", source: { node: "b" }, target: { node: "d" }, data: { collection: "p" } },
  ],
};

describe("the router ants (NAT-007)", () => {
  it("leaves the most pheromone on a link of the short way around a wall", () => {
    let top: readonly number[] = [];
    sharedRouter({ name: "x", rule: byCollection, discount: 1 }, undefined, {
      refine: (ways, search) => {
        const trail = [...pheromone(ways, search)].toSorted((p, q) => q[1] - p[1]);
        const key = trail[0]![0];
        top = search.points!.flatMap((p, i) => (search.neighbours!(i).some((j) => search.link(i, j) === key) ? [p.y] : []));
      },
    }).route(wall);
    expect(top).toHaveLength(2);
    expect(Math.min(...top)).toBeGreaterThan(100);
  });

  it("gives the same routes for the same seed, and other routes for another seed", () => {
    const run = (seed: number): unknown => antsRouter({ name: "ants", rule: byCollection, seed }).route(clustered).routes;
    expect(run(1)).toEqual(run(1));
    expect(run(1)).not.toEqual(run(2));
  });

  it("breaks no hard rule", () => {
    expect(checkProperties(clustered, antsStrategy.run(clustered, ANT_DEFAULTS), 1_000_000)).toEqual([]);
  });
});

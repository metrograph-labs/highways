import { describe, expect, it } from "vitest";
import { edgePlugs } from "../stretches.ts";
import { checkOptions } from "../../strategies/options.ts";
import { catalogOperators } from "../../strategies/unscreened.ts";
import { WayFinder } from "../../ways.ts";
import { clustered, commonTests, fan, flows, hub } from "../fixtures.test-util.ts";
import { DRAINAGE_DEFAULTS, drainageEnergy, drainageNetwork, drainagePlan } from "./index.ts";

/** The corner graph of a board, with an outlet and the corners nearest to the targets of the board. */
const boards = [hub, clustered, fan].map((graph) => {
  const { corners } = new WayFinder(graph.nodes);
  const ends = edgePlugs(graph).map((p) => corners.nearest(p.pt.point));
  return { corners, outlet: corners.nearest(edgePlugs(graph)[0]!.ps.point), sources: ends.filter((i) => i >= 0) };
});

describe("the highway strategy drainage (NAT-011)", () => {
  it("lowers the energy at each sweep, and stops", () => {
    let gained = 0;
    for (const { corners, outlet, sources } of boards) {
      const energies = [0, 1, 2, 5, 20, 50].map((sweeps) => drainageEnergy(corners, drainageNetwork(corners, outlet, sources, { gamma: 0.5, sweeps }), 0.5));
      for (let k = 1; k < energies.length; k++) expect(energies[k]!).toBeLessThanOrEqual(energies[k - 1]! + 1e-6);
      if (energies[4]! < energies[0]! - 1) gained++;
      expect(energies[5]!).toBeCloseTo(energies[4]!, 6);
    }
    expect(gained).toBeGreaterThan(0);
  });

  it("drains each source to the outlet with no cycle, and keeps the flow", () => {
    for (const { corners, outlet, sources } of boards) {
      const { next, flow } = drainageNetwork(corners, outlet, sources, DRAINAGE_DEFAULTS);
      const count = new Float64Array(corners.points.length);
      for (const s of sources) {
        if (next[s] === -2) continue;
        let v = s;
        let steps = 0;
        for (; next[v]! >= 0; v = next[v]!) {
          count[v] = count[v]! + 1;
          expect(++steps).toBeLessThanOrEqual(corners.points.length);
        }
        expect(v).toBe(outlet);
      }
      expect([...flow]).toEqual([...count]);
    }
  });

  it("keeps the shortest ways for gamma 1", () => {
    for (const { corners, outlet, sources } of boards) {
      const still = drainageNetwork(corners, outlet, sources, { gamma: 1, sweeps: 0 });
      const swept = drainageNetwork(corners, outlet, sources, { gamma: 1, sweeps: 20 });
      expect(drainageEnergy(corners, swept, 1)).toBeCloseTo(drainageEnergy(corners, still, 1), 6);
    }
  });

  it("gives a highway for the edges of one source", () => {
    expect(drainagePlan({ graph: fan }, DRAINAGE_DEFAULTS).highways.length).toBeGreaterThan(0);
  });

  it("declares each option in its schema", () => {
    expect(checkOptions(catalogOperators.drainage, DRAINAGE_DEFAULTS)).toEqual([]);
  });

  commonTests("drainage", DRAINAGE_DEFAULTS, drainagePlan, [flows, fan]);
});

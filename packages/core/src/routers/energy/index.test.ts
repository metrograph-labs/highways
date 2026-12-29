import { describe, expect, it } from "vitest";
import { drawnCrossings } from "../../bench/quality.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import { checkOptions } from "../../strategies/options.ts";
import { checkRules, rulesRouter, ELASTIC_RULES } from "../rules/index.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { meanTurn } from "../turn.test-util.ts";
import { ENERGY_DEFAULTS, ENERGY_SCHEMA, energyRoutes, energyRules, energyStrategy } from "./index.ts";

const shared = sharedRouter({ name: "x", rule: byCollection });

describe("the router `energy` (RULE-023)", () => {
  it("has a legal rule file, and a term with the weight 0 is not in it", () => {
    expect(checkRules(energyRules(ENERGY_DEFAULTS))).toEqual([]);
    expect(energyRules({ pull: 0, apart: 0, barrier: 2, angle: 0 }).rules.map((r) => [r.term, r.weight])).toEqual([["hold", 0.05], ["barrier", 2]]);
    expect(Object.keys(ENERGY_SCHEMA)).toEqual(Object.keys(ENERGY_DEFAULTS));
    expect(checkOptions(energyStrategy as never, { eta: 2 })).not.toEqual([]);
  });

  it("keeps the routes of `shared` with no steps", () => {
    const base = shared.route(clustered);
    expect(energyRoutes(clustered, base, { steps: 0 })).toBe(base);
    expect(energyStrategy.run(clustered, { ...ENERGY_DEFAULTS, steps: 0 })).toEqual(base);
  });

  it("lowers the turn of the routes by 8% or more, with the same crossings", () => {
    for (const graph of [hub, clustered]) {
      const base = shared.route(graph);
      const out = energyStrategy.run(graph, ENERGY_DEFAULTS);
      expect(meanTurn(out)).toBeLessThan(0.92 * meanTurn(base));
      expect(drawnCrossings(out.routes.map((r) => r.points))).toBe(drawnCrossings(base.routes.map((r) => r.points)));
    }
    // The step that spreads along the route gains less, and it adds turn on the board `hub`, where the routes are almost straight.
    expect(meanTurn(energyStrategy.run(clustered, { ...ENERGY_DEFAULTS, spread: 4 }))).toBeLessThan(0.95 * meanTurn(shared.route(clustered)));
  });

  it("sends no route back, and the elastic band with the guard `routes` sends some back", () => {
    const sent = { energy: 0, elastic: 0 };
    rulesRouter({ name: "x", rule: byCollection, rules: energyRules(ENERGY_DEFAULTS), descent: "gradient", steps: 30, eta: 0.5, report: (o) => (sent.energy += o.passBack + o.fixBack + o.sentBack) }).route(clustered);
    rulesRouter({ name: "x", rule: byCollection, rules: { ...ELASTIC_RULES, variable: "points", guard: "routes" }, report: (o) => (sent.elastic += o.passBack + o.fixBack + o.sentBack) }).route(clustered);
    expect(sent.energy).toBe(0);
    expect(sent.elastic).toBeGreaterThan(0);
  });
});

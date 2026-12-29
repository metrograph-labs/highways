import { describe, expect, it } from "vitest";
import type { Point } from "../../geom.ts";
import type { Graph, Result } from "../../model.ts";
import { drawnCrossings } from "../../bench/quality.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import { checkOptions } from "../../strategies/options.ts";
import { ADAM_DEFAULTS } from "../adam/index.ts";
import { imageBounds, imageLoss, type ImageLoss } from "../image/index.ts";
import { checkRules, rulesRouter, solveRules, ELASTIC_RULES, type RuleSet, type SolverOutcome } from "../rules/index.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { meanTurn } from "../turn.test-util.ts";
import { ENERGY_DEFAULTS, ENERGY_SCHEMA, energyRoutes, energyRules, energyStrategy, type EnergyOptions } from "./index.ts";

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

  it("keeps the moves of the whole board, and the elastic band with the guard `routes` sends some routes back", () => {
    const outcomes: SolverOutcome[] = [];
    const report = (o: SolverOutcome): void => void outcomes.push(o);
    rulesRouter({ name: "x", rule: byCollection, rules: energyRules(ENERGY_DEFAULTS), descent: "gradient", steps: 30, eta: 0.5, report }).route(clustered);
    rulesRouter({ name: "x", rule: byCollection, rules: { ...ELASTIC_RULES, variable: "points", guard: "routes" }, report }).route(clustered);
    const [energy, elastic] = outcomes;
    // A file on `bends` sends no single route back. A step over a leg or a box drops the whole board, so the test reads that field.
    expect(energy!.dropped).toBe("none");
    expect(energy!.routes).toBeGreaterThan(0);
    expect(elastic!.passBack + elastic!.fixBack + elastic!.sentBack).toBeGreaterThan(0);
  });

  it("draws less ink over the cap with `ink`, and less direction clutter with `clutter`, with the same crossings (RULE-027, RULE-029)", { timeout: 60_000 }, () => {
    const base = shared.route(clustered);
    const boxes = clustered.nodes.map((n) => n.box);
    const lines = (r: Result): (readonly Point[])[] => r.routes.map((x) => x.points);
    const lossOf = (r: Result): ImageLoss => imageLoss(boxes, lines(r), { clutter: 1 }, imageBounds(boxes, lines(base)));
    const run = (options: Partial<EnergyOptions>): Result => energyRoutes(clustered, base, options);
    const plain = lossOf(run({}));
    const [ink, clutter, zoom] = [run({ ink: 3 }), run({ clutter: 0.5 }), run({ ink: 3, levels: 3 })];
    expect(lossOf(ink).density).toBeLessThan(0.99 * plain.density);
    expect(lossOf(clutter).clutter).toBeLessThan(0.99 * plain.clutter);
    for (const result of [ink, clutter, zoom]) expect(drawnCrossings(lines(result))).toBe(drawnCrossings(lines(base)));
  });

  it("moves a way of two routes as it moves the same way of one route, because the way draws one line", () => {
    const nodes = [{ id: "a", box: { x: -20, y: -10, w: 20, h: 20 } }, { id: "b", box: { x: 200, y: -10, w: 20, h: 20 } }];
    const points = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 100, y: 60 }, { x: 180, y: 0 }, { x: 200, y: 0 }];
    const bendsOf = (ids: readonly string[]): readonly Point[] => {
      const graph: Graph = { nodes, edges: ids.map((id) => ({ id, source: { node: "a" }, target: { node: "b" } })) };
      const set: RuleSet = { variable: "bends", guard: "moves", rules: [{ select: "free-image", term: "image", weight: 1, image: { cap: 0 } }] };
      return solveRules(graph, { routes: ids.map((edge) => ({ edge, points })) }, set, { ...ADAM_DEFAULTS, steps: 10, eta: 0.05, clearance: 8, descent: "gradient" }).routes[0]!.points;
    };
    const one = bendsOf(["x"]);
    expect(one).not.toEqual(points);
    bendsOf(["x", "y"]).forEach((p, k) => {
      expect(p.x).toBeCloseTo(one[k]!.x, 9);
      expect(p.y).toBeCloseTo(one[k]!.y, 9);
    });
  });
});

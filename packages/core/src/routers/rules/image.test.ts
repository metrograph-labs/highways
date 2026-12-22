import { describe, expect, it } from "vitest";
import { crossingAngles, drawnSegments } from "../../bench/measures/routes.ts";
import { checkProperties } from "../../bench/properties.ts";
import { measureQuality } from "../../bench/quality.ts";
import type { Box, Point } from "../../geom.ts";
import { clustered, flows, rows } from "../../highways/fixtures.test-util.ts";
import type { Graph } from "../../model.ts";
import { imageBounds, imageLoss, type ImageLossOptions } from "../image/loss.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { checkRules, compileRules, ENERGY_RULES, IMAGE_RULES, RULES_DEFAULTS, rulesRouter, rulesStrategy, TORQUE_RULES, type RuleSet, type SolverOutcome, type TermContext, type Variable, type VariableView } from "./index.ts";

const BOXES: readonly Box[] = [{ x: 0, y: 0, w: 20, h: 20 }, { x: 45, y: 25, w: 20, h: 20 }, { x: 100, y: 60, w: 20, h: 20 }];

/** Three near routes. The variable moves the points 1 and 2 of route 0 by `shift` along (0.6, 0.8). */
function routesAt(shift: number): readonly (readonly Point[])[] {
  const by = (x: number, y: number): Point => ({ x: x + 0.6 * shift, y: y + 0.8 * shift });
  return [
    [{ x: 20, y: 10 }, by(35, 12), by(80, 33), { x: 100, y: 70 }],
    [{ x: 20, y: 11 }, { x: 60, y: 24 }, { x: 100, y: 71 }],
    [{ x: 20, y: 13 }, { x: 50, y: 22 }, { x: 100, y: 68 }],
  ];
}

/** The half of the edges of a dense board. The solver takes much less time on it than on the full board. */
const half: Graph = { ...clustered, edges: clustered.edges.filter((_, i) => i % 2 === 0) };

const VARIABLE: Variable = { route: 0, k: 1, last: 2, nx: 0.6, ny: 0.8, boxes: [] };

describe("the term image (RULE-027, RULE-029 and RULE-031 as a rule)", () => {
  const cases: readonly Partial<ImageLossOptions>[] = [{}, { levels: 3, side: 64 }, { density: 0, clutter: 1 }];
  for (const image of cases) {
    it(`gives the slope of the loss along a variable with ${JSON.stringify(image)}`, () => {
      const bounds = imageBounds(BOXES, routesAt(0));
      const lossOf = (shift: number): number => imageLoss(BOXES, routesAt(shift), image, bounds).total;
      const [a, b] = [routesAt(0.3)[0]![1]!, routesAt(0.3)[0]![2]!];
      const context: TermContext = { clearance: 8, samples: 0, random: () => 0, all: [], pointOf: (r, k) => routesAt(0.3)[r]![k]!, countOf: () => 4, nearOf: () => [], imageOf: (o) => imageLoss(BOXES, routesAt(0.3), o, bounds).gradient };
      const view: VariableView = { variable: VARIABLE, shift: 0.3, a, b, mid: a, samples: [] };
      const [term] = compileRules({ rules: [{ select: "free-image", term: "image", weight: 2, image }] });
      const h = 1e-5;
      const numeric = (2 * (lossOf(0.3 + h) - lossOf(0.3 - h))) / (2 * h);
      expect(Math.abs(numeric)).toBeGreaterThan(1e-3);
      expect(term!(view, context, 5) - 5).toBeCloseTo(numeric, 4);
    });
  }

  it("names each fault of the options of the image", () => {
    const of = (rule: object): string[] => checkRules({ rules: [{ select: "free-image", term: "image", weight: 1, ...rule }] } as unknown as RuleSet);
    expect(of({ image: { side: 64, clutter: 1 } })).toEqual([]);
    expect(of({ image: { side: 8 } })[0]).toContain("from 32 to 512");
    expect(of({ image: { cap: "low" } })[0]).toContain("a number from 0 to 8");
    expect(of({ image: { blur: 2 } })[0]).toContain('no option "blur"');
    expect(of({ select: "free" })[0]).toContain("does not read the selection");
    expect(checkRules({ rules: [{ select: "free", term: "hold", weight: 1, image: {} }] })[0]).toContain('only a term "image"');
  });

  it("lowers the loss of the image on a dense board, with no added crossing and no break", () => {
    const base = sharedRouter({ name: "x", rule: byCollection }).route(clustered);
    const boxes = clustered.nodes.map((n) => n.box);
    const bounds = imageBounds(boxes, base.routes.map((r) => r.points));
    const lossOf = (routes: typeof base.routes): number => imageLoss(boxes, routes.map((r) => r.points), {}, bounds).total;
    const out = rulesRouter({ name: "x", rule: byCollection, rules: IMAGE_RULES }).route(clustered);
    expect(lossOf(out.routes)).toBeLessThan(lossOf(base.routes));
    expect(measureQuality(clustered, out).crossings).toBeLessThanOrEqual(measureQuality(clustered, base).crossings);
    expect(checkProperties(clustered, out, 1_000_000)).toEqual([]);
  }, 60_000);

  it("adds to another rule file as data, with the same routes after a round trip", () => {
    const both: RuleSet = { ...ENERGY_RULES, variable: "points", guard: "routes", rules: [...ENERGY_RULES.rules, { select: "free-image", term: "image", weight: 1, image: { side: 64 } }] };
    const route = (rules: RuleSet): string => JSON.stringify(rulesRouter({ name: "x", rule: byCollection, rules }).route(flows).routes);
    expect(route(JSON.parse(JSON.stringify(both)) as RuleSet)).toBe(route(both));
    expect(route(both)).not.toBe(route({ ...both, rules: ENERGY_RULES.rules }));
  });
});

describe("the rule file of the crossing torque (RULE-049)", () => {
  const run = (graph: Graph, rules: RuleSet): { readonly angle: number; readonly crossings: number; readonly outcome: SolverOutcome | undefined; readonly breaks: number } => {
    let outcome: SolverOutcome | undefined;
    const out = rulesRouter({ name: "x", rule: byCollection, rules, report: (o) => (outcome = o) }).route(graph);
    return { angle: crossingAngles(drawnSegments(out.routes)).mean, crossings: measureQuality(graph, out).crossings, outcome, breaks: checkProperties(graph, out, 1_000_000).length };
  };

  it("turns the crossings of a dense board toward a right angle, with no added crossing and no break", () => {
    const base = sharedRouter({ name: "x", rule: byCollection }).route(half);
    const torque = run(half, TORQUE_RULES);
    expect(torque.angle).toBeGreaterThan(crossingAngles(drawnSegments(base.routes)).mean);
    expect(torque.crossings).toBeLessThanOrEqual(measureQuality(half, base).crossings);
    expect(torque.breaks).toBe(0);
    expect(torque.outcome?.dropped).toBe("none");
  }, 60_000);

  it("is a preset that keeps its own variable and guard", () => {
    for (const [preset, rules] of [["torque", TORQUE_RULES], ["image", IMAGE_RULES]] as const) {
      for (const graph of [flows, rows]) {
        const named = rulesStrategy.run(graph, { ...RULES_DEFAULTS, preset });
        expect(named.routes, preset).toEqual(rulesRouter({ name: "rules", rule: byCollection, rules }).route(graph).routes);
      }
      // The board `rows` has crossings, so each preset gives it other routes than the default does.
      expect(rulesStrategy.run(rows, { ...RULES_DEFAULTS, preset }).routes, preset).not.toEqual(rulesStrategy.run(rows, RULES_DEFAULTS).routes);
    }
  });
});

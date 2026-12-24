import { describe, expect, it } from "vitest";
import { crossingAngles, drawnSegments } from "../../bench/measures/routes.ts";
import type { Point } from "../../geom.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import { ENERGY_RULES, checkRules, compileRules, RULES_DEFAULTS, rulesStrategy, type LegRef, type TermContext, type VariableView } from "./index.ts";

/** Route 0 is a vertical leg with a free leg above it. Route 1 is a line that crosses that vertical leg. */
function boardOf(shift: number): readonly (readonly Point[])[] {
  return [
    [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 25 + shift, y: 40 }, { x: 45 + shift, y: 40 }, { x: 60, y: 80 }],
    [{ x: -20, y: 18 }, { x: 60, y: 22 }],
  ];
}

/** This function gives the energy `cos²θ` at the crossing of the leg 1 of route 0 with route 1, and of the leg 3 if it crosses. */
function energyOf(shift: number): number {
  const [r, s] = boardOf(shift) as [readonly Point[], readonly Point[]];
  const u = { x: r[2]!.x - r[1]!.x, y: r[2]!.y - r[1]!.y };
  const v = { x: s[1]!.x - s[0]!.x, y: s[1]!.y - s[0]!.y };
  const dot = u.x * v.x + u.y * v.y;
  return (dot * dot) / ((u.x * u.x + u.y * u.y) * (v.x * v.x + v.y * v.y));
}

describe("the term angle (RULE-019)", () => {
  it("gives the slope of the energy at a crossing", () => {
    const shift = 1;
    const routes = boardOf(shift);
    const context: TermContext = {
      clearance: 8,
      samples: 0,
      random: () => 0,
      all: [],
      pointOf: (route, k) => routes[route]![k]!,
      countOf: (route) => routes[route]!.length,
      nearOf: (route): readonly LegRef[] => (route === 0 ? [{ route: 1, k: 0 }] : []),
      imageOf: () => [],
    };
    const a = routes[0]![2]!;
    const b = routes[0]![3]!;
    const view: VariableView = { variable: { route: 0, k: 2, last: 3, nx: 1, ny: 0, boxes: [] }, shift, a, b, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, samples: [] };
    const [term] = compileRules({ rules: [{ select: "free-crossings", term: "angle", weight: 1 }] });
    const h = 1e-5;
    const numeric = (energyOf(shift + h) - energyOf(shift - h)) / (2 * h);
    expect(term!(view, context, 0)).toBeCloseTo(numeric, 6);
    expect(numeric).not.toBe(0);
  });

  it("turns the next points of its window too, and each one takes half the part of the point before it (RULE-049)", () => {
    // Route 1 crosses the leg 0 of route 0. The variable is the point 2, so that leg is one leg away.
    const routes: readonly (readonly Point[])[] = [
      [{ x: 0, y: 0 }, { x: 10, y: 30 }, { x: 40, y: 32 }, { x: 60, y: 32 }],
      [{ x: -20, y: 10 }, { x: 40, y: 20 }],
    ];
    const at = (k: number, window: number): number => {
      const context: TermContext = { clearance: 8, samples: 0, random: () => 0, all: [], pointOf: (r, i) => routes[r]![i]!, countOf: (r) => routes[r]!.length, nearOf: (): readonly LegRef[] => [{ route: 1, k: 0 }], imageOf: () => [] };
      const a = routes[0]![k]!;
      const [term] = compileRules({ rules: [{ select: "free-crossings", term: "angle", weight: 1, window }] });
      return term!({ variable: { route: 0, k, last: k, nx: 1, ny: 0, boxes: [] }, shift: 0, a, b: a, mid: a, samples: [] }, context, 0);
    };
    expect(at(1, 1)).not.toBe(0);
    expect(at(2, 1)).toBe(0);
    expect(at(2, 2)).toBeCloseTo(at(1, 1) / 2, 12);
    expect(at(2, 6)).toBe(at(2, 2));
    expect(checkRules({ rules: [{ select: "free-crossings", term: "angle", weight: 1, window: 7 }, { select: "free", term: "hold", weight: 1, window: 2 }] })).toHaveLength(2);
  });

  it("reads the crossings only of the two legs next to a free leg", () => {
    expect(checkRules(ENERGY_RULES)).toEqual([]);
    expect(checkRules({ rules: [{ select: "free", term: "angle", weight: 1 }] })).toHaveLength(1);
  });

  it("keeps the routes the same for each seed under `gradient`, because that method has no sample", () => {
    const first = rulesStrategy.run(clustered, { ...RULES_DEFAULTS, preset: "energy", descent: "gradient", seed: 1 });
    expect(rulesStrategy.run(clustered, { ...RULES_DEFAULTS, preset: "energy", descent: "gradient", seed: 2 }).routes).toEqual(first.routes);
  }, 60_000);

  it("gives a larger mean crossing angle than `elastic` on the board `hub`", () => {
    const energy = rulesStrategy.run(hub, { ...RULES_DEFAULTS, preset: "energy", descent: "gradient" });
    const elastic = rulesStrategy.run(hub, { ...RULES_DEFAULTS, preset: "elastic", descent: "gradient" });
    expect(JSON.stringify(energy.routes)).not.toBe(JSON.stringify(elastic.routes));
    expect(crossingAngles(drawnSegments(energy.routes)).mean).toBeGreaterThanOrEqual(crossingAngles(drawnSegments(elastic.routes)).mean);
  }, 60_000);
});

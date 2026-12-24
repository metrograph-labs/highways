import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { measureQuality } from "../../bench/quality.ts";
import type { Point } from "../../geom.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import type { Route } from "../../model.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { checkRules, compileRules, RULES_DEFAULTS, rulesStrategy, type Rule, type TermContext, type Variable } from "./index.ts";

type Board = readonly (readonly Point[])[];

/** This function gives the slope that one rule adds for the variable `v` on the routes of a board. */
function slopeOf(rule: Rule, board: Board, v: Omit<Variable, "boxes" | "route">): number {
  const context: TermContext = {
    clearance: 8,
    samples: 0,
    random: () => 0,
    all: [],
    pointOf: (route, k) => board[route]![k]!,
    countOf: (route) => board[route]!.length,
    nearOf: () => [],
    imageOf: () => [],
  };
  const a = board[0]![v.k]!;
  const b = board[0]![v.last]!;
  const [term] = compileRules({ rules: [rule] });
  return term!({ variable: { ...v, route: 0, boxes: [] }, shift: 0, a, b, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, samples: [] }, context, 0);
}

/** This function gives the share of the length of the legs that has one of `m` directions, within 2 degrees. */
function shareOfField(routes: readonly Route[], m: number): number {
  let all = 0;
  let on = 0;
  for (const r of routes) for (let k = 1; k < r.points.length; k++) {
    const [p, q] = [r.points[k - 1]!, r.points[k]!];
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    const t = (Math.atan2(q.y - p.y, q.x - p.x) * m) / (2 * Math.PI);
    all += l;
    if (Math.abs(t - Math.round(t)) * (360 / m) <= 2) on += l;
  }
  return on / all;
}

describe("the term direction (RULE-004)", () => {
  const rule: Rule = { select: "free", term: "direction", weight: 1, directions: 8 };
  const board = (x: number): Board => [[{ x: 0, y: 0 }, { x, y: 24 }, { x: 60, y: 31 }]];
  const energy = (x: number): number => {
    const [p, q, r] = board(x)[0] as [Point, Point, Point];
    return [[p, q], [q, r]].reduce((s, [c, d]) => s + (1 - Math.cos(8 * Math.atan2(d!.y - c!.y, d!.x - c!.x))) / 2, 0);
  };

  it("gives the slope of the energy of the two legs at a point", () => {
    const h = 1e-5;
    const numeric = (energy(17 + h) - energy(17 - h)) / (2 * h);
    expect(numeric).not.toBe(0);
    expect(slopeOf(rule, board(17), { k: 1, last: 1, nx: 1, ny: 0 })).toBeCloseTo(numeric, 6);
  });

  it("has no slope on a leg with a direction of the field", () => {
    const on: Board = [[{ x: 0, y: 0 }, { x: 20, y: 20 }, { x: 60, y: 20 }]];
    expect(slopeOf(rule, on, { k: 1, last: 1, nx: 0, ny: 1 })).toBeCloseTo(0, 9);
  });

  it("gives more length in the eight directions than `shared`", () => {
    for (const graph of [hub, clustered]) {
      const base = sharedRouter({ name: "x", rule: byCollection }).route(graph);
      const out = rulesStrategy.run(graph, { ...RULES_DEFAULTS, preset: "magnetic", descent: "gradient" });
      expect(shareOfField(out.routes, 8)).toBeGreaterThan(shareOfField(base.routes, 8));
    }
  }, 60_000);
});

describe("the rule file magnetic", () => {
  it("names a fault of the option `directions`", () => {
    expect(checkRules({ rules: [{ select: "free", term: "direction", weight: 1, directions: 1 }, { select: "free", term: "hold", weight: 1, directions: 4 }] })).toHaveLength(2);
    expect(checkRules({ rules: [{ select: "free-pairs", term: "direction", weight: 1 }] })).toHaveLength(1);
  });

  it("changes the routes, with no break of a hard rule and no added crossing", () => {
    for (const descent of ["adam", "gradient"] as const) {
      const base = sharedRouter({ name: "x", rule: byCollection }).route(clustered);
      const out = rulesStrategy.run(clustered, { ...RULES_DEFAULTS, preset: "magnetic", descent });
      expect(JSON.stringify(out.routes)).not.toBe(JSON.stringify(base.routes));
      expect(checkProperties(clustered, out, 1_000_000), descent).toEqual([]);
      expect(measureQuality(clustered, out).crossings).toBeLessThanOrEqual(measureQuality(clustered, base).crossings);
    }
  }, 60_000);
});

import { describe, expect, it } from "vitest";
import type { Point } from "../../geom.ts";
import type { Rule } from "./index.ts";
import { complianceOf, projector } from "./project.ts";
import type { LegRef, Variable } from "./terms.ts";

/** This function makes `steps` steps of the projection with the free points `free`, and it gives the new routes. */
function projected(routes: readonly (readonly Point[])[], free: readonly LegRef[], rules: readonly Rule[], steps: number, more: Partial<Variable> = {}): Point[][] {
  const variables: Variable[] = free.flatMap((at) => [
    { ...at, last: at.k, nx: 1, ny: 0, boxes: [], ...more },
    { ...at, last: at.k, nx: 0, ny: 1, boxes: [], ...more },
  ]);
  const nearOf = (route: number): LegRef[] => routes.flatMap((pts, r) => (r === route ? [] : pts.slice(1).map((_, k) => ({ route: r, k }))));
  const step = projector({ routes, variables, clearance: 8, nearOf }, { variable: "points", rules });
  const shift = new Float64Array(variables.length);
  for (let i = 0; i < steps; i++) step(shift);
  const out = routes.map((pts) => pts.map((p) => ({ ...p })));
  free.forEach(({ route, k }, i) => {
    for (const at of [{ route, k }, ...(more.copies ?? [])]) out[at.route]![at.k] = { x: routes[route]![k]!.x + shift[2 * i]!, y: routes[route]![k]!.y + shift[2 * i + 1]! };
  });
  return out;
}

describe("the projection of a rule file (RULE-022)", () => {
  it("gives a hard rule no compliance, and a soft rule the compliance of its energy", () => {
    expect(complianceOf({ select: "free", term: "hold", weight: 4, hard: true })).toBe(0);
    expect(complianceOf({ select: "free", term: "hold", weight: 4 })).toBe(1 / 8);
  });

  it("puts a free point in the middle of its two neighbors when only the length pulls it", () => {
    const [route] = projected([[{ x: 0, y: 0 }, { x: 30, y: 60 }, { x: 100, y: 0 }]], [{ route: 0, k: 1 }], [{ select: "free", term: "spring", weight: 1, hard: true }], 200);
    // The last leg of a step has the last word, so the point is at that neighbor when the rule is hard.
    expect(route![1]).toEqual({ x: 100, y: 0 });
    const [soft] = projected([[{ x: 0, y: 0 }, { x: 30, y: 60 }, { x: 100, y: 0 }]], [{ route: 0, k: 1 }], [{ select: "free", term: "spring", weight: 0.001 }], 20_000);
    expect(soft![1]!.x).toBeCloseTo(50, 0);
    expect(soft![1]!.y).toBeCloseTo(0, 1);
  });

  it("moves a point onto the gap of a box when the rule is hard, and less when it is soft", () => {
    const board = [[{ x: 0, y: 13 }, { x: 50, y: 13 }, { x: 100, y: 13 }]];
    const at = (rule: Partial<Rule>): number => projected(board, [{ route: 0, k: 1 }], [{ select: "free-boxes", term: "gap", weight: 0.1, distance: 8, ...rule }], 1, { boxes: [{ x: 45, y: 0, w: 10, h: 10 }] })[0]![1]!.y;
    expect(at({ hard: true })).toBeCloseTo(18, 9);
    // One step of the soft rule moves the point by its part 1 / (1 + 1 / (2 w)) of the 5 units.
    expect(at({})).toBeCloseTo(13 + 5 / 6, 9);
  });

  it("opens the gap between two routes, and moves the two sides by the same distance", () => {
    const board = [[{ x: 0, y: 0 }, { x: 40, y: 10 }, { x: 60, y: 10 }, { x: 100, y: 0 }], [{ x: 0, y: 22 }, { x: 40, y: 12 }, { x: 60, y: 12 }, { x: 100, y: 22 }]];
    const free = [0, 1].flatMap((route) => [1, 2].map((k) => ({ route, k })));
    const out = projected(board, free, [{ select: "free-pairs", term: "gap", weight: 1, distance: 6, hard: true }], 50);
    const mid = (route: number): number => (out[route]![1]!.y + out[route]![2]!.y) / 2;
    expect(mid(1) - mid(0)).toBeCloseTo(6, 1);
    expect((mid(1) + mid(0)) / 2).toBeCloseTo(11, 1);
  });

  it("moves the bend of two routes one time in each step", () => {
    const way = [{ x: 0, y: 0 }, { x: 30, y: 60 }, { x: 100, y: 0 }];
    const pull: Rule = { select: "free", term: "spring", weight: 1 };
    const alone = projected([way], [{ route: 0, k: 1 }], [pull], 1);
    const both = projected([way, way], [{ route: 0, k: 1 }], [pull], 1, { copies: [{ route: 1, k: 1 }] });
    expect(both).toEqual([alone[0], alone[0]]);
  });
});

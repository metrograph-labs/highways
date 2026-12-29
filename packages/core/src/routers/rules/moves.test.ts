import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkProperties } from "../../bench/properties.ts";
import { drawnCrossings } from "../../bench/quality.ts";
import { randomBoard } from "../../bench/random-boards.test-util.ts";
import { pointSegmentDistance, type Box, type Point } from "../../geom.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import type { Graph, Result } from "../../model.ts";
import { ADAM_DEFAULTS } from "../adam/index.ts";
import { energyRules } from "../energy/index.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { xpbdRules } from "../xpbd/index.ts";
import { checkRules, descentFaults, ELASTIC_RULES, ENERGY_RULES, REPULSION_RULES, solveRules, type RuleSet, type SolverOptions, type SolverOutcome } from "./index.ts";
import { moveField, moveLimits } from "./moves.ts";

const shared = sharedRouter({ name: "x", rule: byCollection });

/** This function runs one rule file on the routes of `shared`, and it gives the outcome of the guards too. */
function solved(graph: Graph, set: RuleSet, options: Partial<SolverOptions> = {}): { base: Result; out: Result; outcome: SolverOutcome } {
  const base = shared.route(graph);
  let outcome: SolverOutcome | undefined;
  const out = solveRules(graph, base, set, { ...ADAM_DEFAULTS, ...options, report: (o) => (outcome = o) });
  return { base, out, outcome: outcome! };
}

/** Each rule file with its method. The step size of the last file is so large that a step with no limit takes many points over a leg. */
const FILES: Readonly<Record<string, readonly [RuleSet, Partial<SolverOptions>]>> = {
  "the elastic band on points": [{ ...ELASTIC_RULES, variable: "points", guard: "moves" }, { steps: 40 }],
  "the repulsion on legs": [{ ...REPULSION_RULES, variable: "legs", guard: "moves" }, { steps: 40 }],
  "the energy on bends": [energyRules({ pull: 1, apart: 1, barrier: 1, angle: 1 }), { descent: "gradient", steps: 30, eta: 0.3 }],
  "the energy with a spread": [energyRules({ pull: 1, apart: 1, barrier: 1, angle: 1 }), { descent: "covariant", steps: 30, eta: 0.3 }],
  "the projection": [xpbdRules({ clearance: 8, pull: 1, apart: 1, least: 4 }), { descent: "projection", steps: 10 }],
  "the energy with long steps": [{ ...ENERGY_RULES, variable: "bends", guard: "moves" }, { descent: "gradient", steps: 30, eta: 1 }],
};

type Lines = readonly (readonly Point[])[];

/** This function gives the points that meet a leg of a route or a side of a box during one step, in which each point goes on a straight line. A point that starts on a leg is not in the list. */
function meetings(from: Lines, to: Lines, boxes: readonly Box[]): string[] {
  type Way = readonly [Point, Point];
  const still = (p: Point): Way => [p, p];
  const lines: Way[][] = from.map((line, r) => line.map((p, k): Way => [p, to[r]![k]!]));
  for (const b of boxes) {
    const [x, y, X, Y] = [b.x, b.y, b.x + b.w, b.y + b.h];
    lines.push([{ x, y }, { x: X, y }, { x: X, y: Y }, { x, y: Y }, { x, y }].map(still));
  }
  const at = ([p, q]: Way, t: number): Point => ({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) });
  const met: string[] = [];
  lines.forEach((line, r) => line.forEach((p, k) => {
    lines.forEach((other, s) => {
      for (let m = 1; m < other.length; m++) {
        const [a, b] = [other[m - 1]!, other[m]!];
        if (pointSegmentDistance(p[0], a[0], b[0]) < 0.1) continue;
        // The side of the point is a polynomial of the second degree in the time of the step. The point can meet the leg only at a root of it.
        const side = (t: number): number => {
          const [u, v, w] = [at(a, t), at(b, t), at(p, t)];
          return (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
        };
        const [c, half, end] = [side(0), side(0.5), side(1)];
        const [q2, q1] = [2 * (c + end - 2 * half), 4 * half - end - 3 * c];
        const root = Math.sqrt(q1 * q1 - 4 * q2 * c);
        const roots = Math.abs(q2) < 1e-12 ? [-c / q1] : [(-q1 - root) / (2 * q2), (-q1 + root) / (2 * q2)];
        for (const t of [...roots.filter((v) => v >= 0 && v <= 1), 1]) if (pointSegmentDistance(at(p, t), at(a, t), at(b, t)) < 1e-6) met.push(`point ${k} of line ${r}, leg ${m} of line ${s}`);
      }
    });
  }));
  return met;
}

describe("the guard `moves` (RULE-011, RULE-023)", () => {
  it("finds a point that jumps over a leg and one that goes round its end", () => {
    const leg = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
    const step = (a: Point, b: Point, boxes: readonly Box[] = []): number => meetings([leg, [a]], [leg, [b]], boxes).length;
    expect(step({ x: 50, y: 10 }, { x: 50, y: -10 })).toBe(1);
    expect(step({ x: 50, y: 10 }, { x: 50, y: 1 })).toBe(0);
    expect(step({ x: 120, y: 10 }, { x: 120, y: -10 })).toBe(0);
    expect(step({ x: 50, y: 60 }, { x: 50, y: 40 }, [{ x: 0, y: 20, w: 100, h: 30 }])).toBe(1);
  });

  it.each(Object.entries(FILES))("keeps each crossing and sends no route back: %s", { timeout: 120_000 }, (name, [set, options]) => {
    let moved = 0;
    fc.assert(
      fc.property(randomBoard, (graph) => {
        const { base, out, outcome } = solved(graph, set, options);
        moved += outcome.routes;
        expect([outcome.dropped, outcome.passBack, outcome.fixBack, outcome.sentBack]).toEqual(["none", 0, 0, 0]);
        expect(drawnCrossings(out.routes.map((r) => r.points))).toBe(drawnCrossings(base.routes.map((r) => r.points)));
        expect(checkProperties(graph, out)).toEqual(checkProperties(graph, base));
      }),
      { seed: seedOf(`rules/moves/${name}`), numRuns: 40 },
    );
    // A guard that moves nothing keeps each crossing too.
    expect(moved).toBeGreaterThan(40);
  });

  it.each(Object.entries(FILES))("crosses no box side and no leg at each step, not only at the last one: %s", { timeout: 120_000 }, (name, [set, options]) => {
    let steps = 0;
    let checked = 0;
    fc.assert(
      fc.property(randomBoard, (graph) => {
        const routed = shared.route(graph);
        // The solver reads the routes in the order of their ids, so the watched points have the same order.
        const base: Result = { ...routed, routes: [...routed.routes].sort((a, b) => (a.edge < b.edge ? -1 : 1)) };
        const crossings = drawnCrossings(base.routes.map((r) => r.points));
        const breaks = checkProperties(graph, { routes: base.routes });
        const boxes = graph.nodes.map((n) => n.box);
        let last: Lines | undefined;
        const watch = (points: Lines): void => {
          steps++;
          // A solver can cut the first legs, so the first watched step has more points than the routes. The crossings of that step stand for it.
          const before = last ?? base.routes.map((r) => r.points);
          if (before.every((line, i) => line.length === points[i]!.length)) {
            checked++;
            expect(meetings(before, points, boxes)).toEqual([]);
          }
          last = points.map((line) => line.map((p) => ({ ...p })));
          expect(drawnCrossings(points)).toBe(crossings);
          expect(checkProperties(graph, { routes: base.routes.map((r, i) => ({ ...r, points: points[i]! })) })).toEqual(breaks);
        };
        solveRules(graph, base, set, { ...ADAM_DEFAULTS, ...options, watch });
      }),
      { seed: seedOf(`rules/moves/steps/${name}`), numRuns: 10 },
    );
    expect(steps).toBeGreaterThanOrEqual(50);
    expect(checked).toBeGreaterThanOrEqual(0.9 * steps);
  });

  it("limits a point to a part of the room before the leg", () => {
    // The point 2 is 10 units over the leg from 0 to 1, and only it moves.
    const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 10 }];
    const field = moveField({ points, free: [false, false, true], legs: [[0, 1]] }, [], 32, 4);
    expect(field.pairs).toEqual([{ point: 2, from: 0, to: 1, least: 1 }]);
    const limits = moveLimits(field);
    expect(limits[2]).toBeCloseTo(0.45 * 9, 9);
    expect(limits[2]).toBeLessThan(9 / 2);
  });

  it("keeps the gap of a box, half of a small gap, and the whole of a touch", () => {
    const leastAt = (y: number, box: boolean): number | undefined => {
      const line: readonly Point[] = box ? [] : [{ x: 0, y: 0 }, { x: 100, y: 0 }];
      const field = moveField({ points: [...line, { x: 50, y }], free: [...line.map(() => false), true], legs: box ? [] : [[0, 1]] }, box ? [{ x: 0, y: -20, w: 100, h: 20 }] : [], 8, 4);
      return field.pairs[0]?.least;
    };
    expect(leastAt(10, true)).toBeCloseTo(4, 5);
    expect(leastAt(3, true)).toBe(1.5);
    expect(leastAt(0.5, false)).toBe(0.25);
    expect(leastAt(0.05, false)).toBe(0.05);
  });

  it("has no pair of two things that stay, and no pair of a leg and a point on its end", () => {
    const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 10 }, { x: 100, y: 0 }];
    expect(moveField({ points, free: [false, false, false, false], legs: [[0, 1]] }, [], 32, 4).pairs).toEqual([]);
    expect(moveField({ points, free: [true, false, false, true], legs: [[0, 1]] }, [], 32, 4).pairs.map((p) => p.point)).toEqual([2]);
  });
});

describe("the variable `bends`", () => {
  const set = energyRules({ pull: 1, apart: 1, barrier: 1, angle: 1 });

  it("keeps each shared way shared, with its runs on the routes", () => {
    let runs = 0;
    for (const graph of [hub, clustered]) {
      const { base, out } = solved(graph, set, { descent: "gradient", steps: 60, eta: 0.3 });
      // The points of the routes at one place before are at one place after, so the text of the place gives a function.
      const places = new Map<string, string>();
      base.routes.forEach((r, i) =>
        r.points.forEach((p, k) => {
          const to = JSON.stringify(out.routes[i]!.points[k]);
          const from = `${p.x},${p.y}`;
          if (k > 0 && k < r.points.length - 1) expect(places.get(from) ?? to).toBe(to);
          places.set(from, to);
        }),
      );
      const byEdge = new Map(out.routes.map((r) => [r.edge, new Set(r.points.map((p) => `${p.x},${p.y}`))]));
      for (const [i, run] of (out.runs ?? []).entries()) {
        for (const edge of run.edges) for (const p of run.points) expect(byEdge.get(edge)!.has(`${p.x},${p.y}`)).toBe(true);
        if (JSON.stringify(run.points) !== JSON.stringify(base.runs![i]!.points)) runs++;
      }
    }
    // The other variables leave the runs at their places.
    expect(runs).toBeGreaterThan(0);
  });

  it("moves more bends than the variable `points`", () => {
    const variables = (variable: "points" | "bends"): number => solved(clustered, { ...ENERGY_RULES, variable, guard: "moves" }, { descent: "gradient", steps: 1 }).outcome.variables;
    expect(variables("bends")).toBeGreaterThan(variables("points"));
  });
});

describe("the check of a rule file with the new values", () => {
  it("refuses `bends` with a guard that sends one route back", () => {
    expect(checkRules({ ...ENERGY_RULES, variable: "bends", guard: "moves" })).toEqual([]);
    expect(checkRules({ ...ENERGY_RULES, variable: "bends", guard: "routes" })).toEqual(['The variable "bends" needs the guard "moves".']);
    expect(checkRules({ ...ENERGY_RULES, variable: "bends" })).toHaveLength(1);
  });

  it("refuses a barrier between two routes, and a value `hard` that is not true or false", () => {
    expect(checkRules({ rules: [{ select: "free-boxes", term: "barrier", weight: 1, distance: 4 }] })).toEqual([]);
    expect(checkRules({ rules: [{ select: "free-pairs", term: "barrier", weight: 1 }] })).toHaveLength(1);
    expect(checkRules({ rules: [{ select: "free-boxes", term: "gap", weight: 1, hard: 1 }] } as unknown as RuleSet)).toHaveLength(1);
  });

  it("refuses a method that cannot take the file", () => {
    expect(descentFaults(ENERGY_RULES, "gradient")).toEqual([]);
    expect(descentFaults(ENERGY_RULES, "covariant")).toEqual(['The method "covariant" needs the variable "points" or "bends".']);
    expect(descentFaults({ ...ENERGY_RULES, variable: "points" }, "projection")).toEqual(['Rule 4: the method "projection" has no term "angle".']);
    expect(() => solved(hub, ENERGY_RULES, { descent: "projection" })).toThrow('needs the variable "points"');
  });
});

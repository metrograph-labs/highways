/**
 * The projection of a rule file (RULE-022, after Müller and others 2007, and Macklin and others 2016). One rule at a time moves its points to the place where the rule holds.
 * Each rule has a compliance. A rule with the compliance 0 is hard, and it moves its points all the way.
 * The points have no speed, and a rule keeps no multiplier between two steps. So more steps make a soft rule firmer, as in the first form of the method.
 */
import { nearestOnSegment } from "@mark1russell7/layout-contract";
import type { Box, Point } from "../../geom.ts";
import type { Rule, RuleSet } from "./language.ts";
import { nearestOfBox, type LegRef, type Variable } from "./terms.ts";

/** The parts of a board that the projection reads. */
export interface ProjectionInput {
  readonly routes: readonly (readonly Point[])[];
  /** The variables of `points` or `bends`: the x part and then the y part of each free point. */
  readonly variables: readonly Variable[];
  /** The distance of a term `gap` with no own distance. */
  readonly clearance: number;
  /** This function gives the legs of other routes that a leg can reach. */
  readonly nearOf: (route: number, k: number) => readonly LegRef[];
}

/** One point of the projection. A point that stays has the weight 0. */
interface Body {
  x: number;
  y: number;
  readonly x0: number;
  readonly y0: number;
  readonly free: 0 | 1;
}

/** This function gives the compliance of a rule. The energy `w C²` is the energy `C² / (2 α)` of a compliant rule, so `α` is `1 / (2 w)`. A hard rule has the compliance 0. */
export function complianceOf(rule: Rule): number {
  return rule.hard === true ? 0 : 1 / (2 * rule.weight);
}

/** This function moves two points of a leg, with the shares `s` and `t` of the place on the leg, along the direction `(ux, uy)`. It gives the sum of the weights. */
function push(a: Body, b: Body, t: number, ux: number, uy: number, size: number): void {
  a.x += a.free * (1 - t) * size * ux;
  a.y += a.free * (1 - t) * size * uy;
  b.x += b.free * t * size * ux;
  b.y += b.free * t * size * uy;
}

/** This function gives the weight of a place at the share `t` of a leg. */
const weightAt = (a: Body, b: Body, t: number): number => a.free * (1 - t) * (1 - t) + b.free * t * t;

/** This function gives the share of the leg from `a` to `b` at which the point `q` of the leg is. */
function shareOf(a: Point, b: Point, q: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  return len === 0 ? 0 : ((q.x - a.x) * dx + (q.y - a.y) * dy) / len;
}

/** This function tells if a point is in a box. */
const holds = (b: Box, p: Point): boolean => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

/**
 * This function gives the step of the projection for a rule file. The step takes the shift of each variable and changes it.
 * A step goes through the rules in the order of the file, and through the points in the order of the routes. Each rule reads the places that the rule before it left.
 * The terms are `hold`, `spring` and `gap`. The check of the rule file refuses the other terms for this method.
 */
export function projector({ routes, variables, clearance: c, nearOf }: ProjectionInput, set: RuleSet): (shift: Float64Array) => void {
  // The points that stay at one place are one body, so a leg that several routes draw is one leg.
  const still = new Map<string, Body>();
  const bodyAt = (p: Point): Body => {
    const key = `${p.x},${p.y}`;
    let body = still.get(key);
    if (body === undefined) still.set(key, (body = { x: p.x, y: p.y, x0: p.x, y0: p.y, free: 0 }));
    return body;
  };
  const bodies: Body[][] = routes.map((points) => points.map(bodyAt));
  const free: { readonly body: Body; readonly route: number; readonly k: number; readonly boxes: readonly Box[] }[] = [];
  for (let i = 0; i < variables.length; i += 2) {
    const { route, k, boxes, copies = [] } = variables[i]!;
    const body = { ...bodies[route]![k]!, free: 1 as const };
    bodies[route]![k] = body;
    for (const copy of copies) bodies[copy.route]![copy.k] = body;
    free.push({ body, route, k, boxes });
  }
  // The legs with a free end, each one time.
  const legs: { readonly route: number; readonly k: number; readonly a: Body; readonly b: Body; readonly boxes: readonly Box[] }[] = [];
  const seen = new Map<Body, Set<Body>>();
  const boxesOf = new Map(free.map((f) => [f.body, f.boxes]));
  bodies.forEach((points, route) => {
    for (let k = 0; k + 1 < points.length; k++) {
      const a = points[k]!;
      const b = points[k + 1]!;
      if (a.free + b.free === 0 || a === b || seen.get(a)?.has(b) || seen.get(b)?.has(a)) continue;
      seen.set(a, (seen.get(a) ?? new Set()).add(b));
      const boxes = [...new Set([...(boxesOf.get(a) ?? []), ...(boxesOf.get(b) ?? [])])];
      legs.push({ route, k, a, b, boxes });
    }
  });

  const hold = (alpha: number): void => {
    for (const { body } of free) {
      body.x += (body.x0 - body.x) / (1 + alpha);
      body.y += (body.y0 - body.y) / (1 + alpha);
    }
  };
  const spring = (alpha: number): void => {
    for (const { a, b } of legs) {
      const part = 1 / (a.free + b.free + alpha);
      const dx = (b.x - a.x) * part;
      const dy = (b.y - a.y) * part;
      a.x += a.free * dx;
      a.y += a.free * dy;
      b.x -= b.free * dx;
      b.y -= b.free * dy;
    }
  };
  const gapBoxes = (alpha: number, D: number): void => {
    for (const { a, b, boxes } of legs) {
      for (const box of boxes) {
        for (const t of a.free === 1 ? [0, 0.5] : [0.5]) {
          const p = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
          // A box that holds the point is a frame. The hard rule of the solver has the case of a box in the way.
          if (holds(box, p)) continue;
          const q = nearestOfBox(p, box);
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d >= D || d <= 1e-9) continue;
          push(a, b, t, dx / d, dy / d, (D - d) / (weightAt(a, b, t) + alpha));
        }
      }
    }
  };
  const gapPairs = (alpha: number, D: number): void => {
    for (const { route, k, a, b } of legs) {
      for (const other of nearOf(route, k)) {
        const e = bodies[other.route]![other.k]!;
        const f = bodies[other.route]![other.k + 1]!;
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const q = nearestOnSegment(mid, e, f);
        const dx = mid.x - q.x;
        const dy = mid.y - q.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= D || d <= 1e-9) continue;
        const t = shareOf(e, f, q);
        const size = (D - d) / (weightAt(a, b, 0.5) + weightAt(e, f, t) + alpha);
        push(a, b, 0.5, dx / d, dy / d, size);
        push(e, f, t, -dx / d, -dy / d, size);
      }
    }
  };
  const steps = set.rules.map((rule): (() => void) => {
    const alpha = complianceOf(rule);
    const D = rule.distance ?? c;
    if (rule.term === "hold") return () => hold(alpha);
    if (rule.term === "spring") return () => spring(alpha);
    return rule.select === "free-pairs" ? () => gapPairs(alpha, D) : () => gapBoxes(alpha, D);
  });
  return (shift) => {
    free.forEach(({ body }, i) => {
      body.x = body.x0 + shift[2 * i]!;
      body.y = body.y0 + shift[2 * i + 1]!;
    });
    for (const step of steps) step();
    free.forEach(({ body }, i) => {
      shift[2 * i] = body.x - body.x0;
      shift[2 * i + 1] = body.y - body.y0;
    });
  };
}

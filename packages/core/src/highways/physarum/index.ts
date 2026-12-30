/**
 * The highway strategy `physarum` (NAT-001): the tubes of a slime mold on the corner graph, after Tero and others (2007, 2010).
 * A tube with much flow grows, and a tube with little flow dies. The tubes that stay are the network of the highways.
 */
import { rng } from "../../fixtures.ts";
import type { Point } from "../../geom.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import type { CornerGraph } from "../../visibility.ts";
import { WayFinder } from "../../ways.ts";
import { discountedCorridorPlan } from "../approval/index.ts";
import type { HighwayInput, HighwayPlan } from "../model.ts";
import { networkOf, setConductance, solve } from "../network.ts";
import { edgePlugs } from "../stretches.ts";

/** The options of the highway strategy `physarum` (NAT-001). */
export interface PhysarumOptions {
  /** The power of the growth `q^gamma / (1 + q^gamma)`, from 1 to 3. A larger power gives fewer tubes. The default is 3. */
  readonly gamma: number;
  /** The flow that one edge sends, from 0.2 to 6. A smaller flow gives fewer tubes. The default is 1. */
  readonly flow: number;
  /** The number of steps of the growth, from 5 to 100. The default is 30. */
  readonly steps: number;
  /** The number of solves of each step, from 1 to 16. Each solve holds all edges, and each edge has a seeded sign. The default is 4. */
  readonly sketch: number;
  /** A tube with less than this conductance is no highway, from 0.01 to 0.5. The default is 0.05. */
  readonly keep: number;
  /** The power of the conductance in the price of a link, from 0 to 2. The default is 1. */
  readonly beta: number;
  /** The seed of the signs. The default is 1. */
  readonly seed: number;
  /** A highway has this number of edges or more. The default is 2. */
  readonly minSize: number;
}

/** The default options of the strategy `physarum`. */
export const PHYSARUM_DEFAULTS: Readonly<PhysarumOptions> = Object.freeze({ gamma: 3, flow: 1, steps: 30, sketch: 4, keep: 0.05, beta: 1, seed: 1, minSize: 2 });

/** The declarations of the options of the strategy `physarum` (NAT-001). */
export const PHYSARUM_SCHEMA: OptionSchema<PhysarumOptions> = {
  gamma: { type: "number", min: 1, max: 3, step: 0.1, marks: [1, 1.8, 3], default: 3, describe: "The power of the growth. A larger power gives fewer tubes." },
  flow: { type: "number", min: 0.2, max: 6, step: 0.1, marks: [0.2, 1, 6], default: 1, describe: "The flow that one edge sends. A smaller flow gives fewer tubes." },
  steps: { type: "integer", min: 5, max: 100, step: 1, default: 30, describe: "The number of steps of the growth." },
  sketch: { type: "integer", min: 1, max: 16, step: 1, default: 4, describe: "The number of solves of each step." },
  keep: { type: "number", min: 0.01, max: 0.5, step: 0.01, marks: [0.05, 0.2], default: 0.05, describe: "A tube with less conductance is no highway." },
  beta: { type: "number", min: 0, max: 2, step: 0.1, marks: [0, 1, 2], default: 1, describe: "The power of the conductance in the price of a link." },
  seed: { type: "integer", min: 0, max: 1_000_000, step: 1, default: 1, describe: "The seed of the signs." },
  minSize: { type: "integer", min: 2, max: 10, step: 1, default: 2, describe: "A stretch with fewer edges is not a highway." },
};

/** The least conductance of a tube. It keeps each solve defined, and a dead tube can grow again. */
const LEAST = 1e-4;

/** The share of the way to its new size that a tube goes in one step. */
const RATE = 0.5;

/**
 * This function gives the conductance of each tube of the corner graph after the growth, from 0 to 1.
 * The key of a tube is `i × M + j` with `i < j`. Each pair of points sends the flow `flow` from its first point to its second one.
 * Each step solves the pressures with the tubes of that time. The size `q` of the flow is the root of the mean square over the solves.
 * A tube then goes half of the way to `q^gamma / (1 + q^gamma)`.
 */
export function tubes(corners: CornerGraph, pairs: readonly (readonly [Point, Point])[], o: Readonly<Pick<PhysarumOptions, "gamma" | "flow" | "steps" | "sketch" | "seed">>): Map<number, number> {
  const M = corners.points.length;
  const poles = pairs.map(([a, b]) => [corners.nearest(a), corners.nearest(b)] as const).filter(([i, j]) => i >= 0 && j >= 0 && i !== j);
  if (poles.length === 0) return new Map();
  const net = networkOf(corners);
  const size = new Float64Array(net.c.length).fill(1);
  const random = rng(o.seed);
  const solves = Math.max(1, Math.floor(o.sketch));
  for (let step = 0; step < o.steps; step++) {
    setConductance(net, (l) => size[l]! / net.length[l]!);
    const squares = new Float64Array(size.length);
    for (let s = 0; s < solves; s++) {
      const rhs = new Float64Array(M);
      for (const [i, j] of poles) {
        const unit = random() < 0.5 ? -o.flow : o.flow;
        rhs[i] = rhs[i]! + unit;
        rhs[j] = rhs[j]! - unit;
      }
      const p = solve(net, rhs);
      for (let l = 0; l < size.length; l++) {
        const q = net.c[l]! * (p[net.a[l]!]! - p[net.b[l]!]!);
        squares[l] = squares[l]! + q * q;
      }
    }
    for (let l = 0; l < size.length; l++) {
      const grown = Math.sqrt(squares[l]! / solves) ** o.gamma;
      size[l] = Math.max(LEAST, size[l]! + RATE * (grown / (1 + grown) - size[l]!));
    }
  }
  return new Map(Array.from(size, (v, l) => [net.a[l]! * M + net.b[l]!, v] as const));
}

/**
 * This function gives the highways of the tubes (NAT-001). The edges with a box between their ends grow the tubes.
 * Each edge then takes its cheapest way, where a link costs its length over the power `beta` of its tube. Each stretch on thick tubes with `minSize` edges or more is a highway.
 */
export function physarumPlan(input: HighwayInput, o: Readonly<PhysarumOptions>): HighwayPlan {
  const finder = new WayFinder(input.graph.nodes);
  const plugs = edgePlugs(input.graph);
  const pairs = plugs.map(({ ps, pt }) => [finder.out(ps), finder.out(pt)] as const).filter(([a, b]) => !finder.obstacles.clear(a, b, finder.margin));
  const size = tubes(finder.corners, pairs, o);
  const picked = new Set([...size].filter(([, v]) => v >= o.keep).map(([k]) => k));
  if (picked.size === 0) return { highways: [] };
  const M = finder.corners.points.length;
  // A tube is never thicker than 1, so a link never costs less than its length.
  const cost = (i: number, j: number, d: number): number => d / Math.max(o.keep, size.get(i < j ? i * M + j : j * M + i) ?? 0) ** o.beta;
  return discountedCorridorPlan(finder, plugs, picked, { discount: 0, minSize: Math.max(2, Math.floor(o.minSize)) }, { cost, floor: 1 });
}

/**
 * The highway strategy `physarum` (NAT-001). It is not a built-in strategy, so no default and no page offers it.
 * A screen module or a consumer adds it to a registry.
 */
export const physarumStrategy: Strategy<"highway", PhysarumOptions> = defineStrategy({
  step: "highway",
  name: "physarum",
  describe: "Slime mold tubes (NAT-001). A link of the corner graph with much flow grows, a link with little flow dies, and the edges ride the links that stay.",
  defaults: { ...PHYSARUM_DEFAULTS },
  schema: PHYSARUM_SCHEMA,
  maxNodes: 2_000,
  run: physarumPlan,
});

/**
 * The router `ants` (NAT-007): an ant colony on the corner graph, after Dorigo, Maniezzo and Colorni (1996), with the limits of MAX-MIN (Stützle and Hoos, 2000).
 * The ants of each edge walk from its first corner to its last one. A short walk leaves more pheromone, and the pheromone of old walks goes away.
 * The edges of one collection share their pheromone, so their ways meet.
 */
import { rng } from "../../fixtures.ts";
import { dist } from "../../geom.ts";
import type { Graph, GroupRule, Result, Router } from "../../model.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { sharedRouter, type SharedSearch, type Way } from "../shared.ts";
import { byCollection } from "../trunks.ts";

/** The options of the router `ants` (NAT-007). */
export interface AntOptions {
  /** The power of the pheromone in the choice of a link, from 0 to 2. The default is 1. */
  readonly alpha: number;
  /** The power of the sight in the choice of a link, from 1 to 5. An ant sees how much longer a link makes its walk. The default is 5. */
  readonly beta: number;
  /** The share of the pheromone that goes away in each round, from 0.02 to 0.5. The default is 0.1. */
  readonly rho: number;
  /** The number of ants of each edge in each round, from 1 to 10. The default is 4. */
  readonly ants: number;
  /** The number of rounds, from 5 to 100. The default is 30. */
  readonly rounds: number;
  /** The discount of a link with the most pheromone in the last search, from 0 to 0.9. The default is 0.9. The discount of `shared` is 0.5. */
  readonly pull: number;
  /** The seed of the walks. The default is 1. */
  readonly seed: number;
}

/** The default options of the router `ants`. */
export const ANT_DEFAULTS: Readonly<AntOptions> = Object.freeze({ alpha: 1, beta: 5, rho: 0.1, ants: 4, rounds: 30, pull: 0.9, seed: 1 });

/** The declarations of the options of the router `ants` (NAT-007). */
export const ANT_SCHEMA: OptionSchema<AntOptions> = {
  alpha: { type: "number", min: 0, max: 2, step: 0.1, marks: [0.5, 1, 2], default: 1, describe: "The power of the pheromone in the choice of a link." },
  beta: { type: "number", min: 1, max: 5, step: 0.5, marks: [1, 2, 5], default: 5, describe: "The power of the sight in the choice of a link." },
  rho: { type: "number", min: 0.02, max: 0.5, step: 0.01, marks: [0.02, 0.1, 0.5], default: 0.1, describe: "The share of the pheromone that goes away in each round." },
  ants: { type: "integer", min: 1, max: 10, step: 1, default: 4, describe: "The number of ants of each edge in each round." },
  rounds: { type: "integer", min: 5, max: 100, step: 1, default: 30, describe: "The number of rounds." },
  pull: { type: "number", min: 0, max: 0.9, step: 0.05, marks: [0, 0.5, 0.9], default: 0.9, describe: "The discount of a link with the most pheromone in the last search." },
  seed: { type: "integer", min: 0, max: 1_000_000, step: 1, default: 1, describe: "The seed of the walks." },
};

/** The most and the least pheromone of a link. Each link starts with the most, so the first ants look around. */
const MOST = 1;
const LEAST = 0.01;

/** An ant gives up after this many times the links of the first way of its edge, plus 8. */
const PATIENCE = 4;

/**
 * This function sends the ants of the edges of one key, round by round, and it gives the pheromone of each link (NAT-007). The key of a link is `search.link(i, j)`.
 * An ant takes a link with the chance `τ^alpha × η^beta`. The sight `η` is 1 over 1 plus the extra length of the link, in units of the mean link of the first ways.
 * A round takes away the share `rho`. Each ant at its goal then adds `rho` times the first length over its own length, shared by the ants of the edge.
 */
export function pheromone(ways: readonly Way[], search: SharedSearch, options: Partial<AntOptions> = {}): Map<number, number> {
  const o = { ...ANT_DEFAULTS, ...options };
  const points = search.points;
  const neighbours = search.neighbours;
  const trail = new Map<number, number>();
  if (!points || !neighbours) return trail;
  const n = search.corners;
  const walks = ways
    .map((w) => w.ids.filter((i) => i < n))
    .filter((ids) => ids.length >= 2 && ids[0] !== ids.at(-1))
    .map((ids) => ({ from: ids[0]!, to: ids.at(-1)!, links: ids.length - 1, length: ids.slice(1).reduce((s, j, k) => s + dist(points[ids[k]!]!, points[j]!), 0) }));
  if (walks.length === 0) return trail;
  const unit = Math.max(1e-9, walks.reduce((s, w) => s + w.length, 0) / walks.reduce((s, w) => s + w.links, 0));
  const random = rng(o.seed);
  // Each link that an ant took is in the map. Each other link still has the same amount, and this amount only goes away.
  let rest = MOST;
  const level = (k: number): number => trail.get(k) ?? rest;
  const chances: number[] = [];
  const walk = (w: (typeof walks)[number]): { readonly links: readonly number[]; readonly length: number } | undefined => {
    const seen = new Set([w.from]);
    const links: number[] = [];
    const goal = points[w.to]!;
    let at = w.from;
    let length = 0;
    for (let step = 0; step < PATIENCE * w.links + 8; step++) {
      const left = dist(points[at]!, goal);
      const next = neighbours(at);
      let sum = 0;
      chances.length = 0;
      for (const j of next) {
        const extra = dist(points[at]!, points[j]!) + dist(points[j]!, goal) - left;
        const chance = seen.has(j) ? 0 : level(search.link(at, j)) ** o.alpha * (1 / (1 + Math.max(0, extra) / unit)) ** o.beta;
        sum += chance;
        chances.push(chance);
      }
      if (sum <= 0) return undefined;
      let draw = random() * sum;
      let pick = chances.length - 1;
      for (let i = 0; i < chances.length; i++) {
        draw -= chances[i]!;
        if (draw < 0) {
          pick = i;
          break;
        }
      }
      while (chances[pick] === 0) pick--;
      const j = next[pick]!;
      links.push(search.link(at, j));
      length += dist(points[at]!, points[j]!);
      if (j === w.to) return { links, length };
      seen.add(j);
      at = j;
    }
    return undefined;
  };
  for (let round = 0; round < o.rounds; round++) {
    const added = new Map<number, number>();
    for (const w of walks)
      for (let a = 0; a < o.ants; a++) {
        const end = walk(w);
        if (end === undefined) continue;
        for (const k of end.links) added.set(k, (added.get(k) ?? 0) + (o.rho * w.length) / (end.length * o.ants));
      }
    for (const k of added.keys()) if (!trail.has(k)) trail.set(k, rest);
    for (const [k, v] of trail) trail.set(k, Math.min(MOST, Math.max(LEAST, (1 - o.rho) * v + (added.get(k) ?? 0))));
    rest = Math.max(LEAST, (1 - o.rho) * rest);
  }
  return trail;
}

/**
 * This function gives each edge its last way (NAT-007): the cheapest way, where a link with the most pheromone costs `1 - pull` times its length.
 * An edge with no partner in its collection keeps its way, because its ants have nothing to share.
 */
export function antWays(ways: readonly Way[], search: SharedSearch, options: Partial<AntOptions> = {}): void {
  const o = { ...ANT_DEFAULTS, ...options };
  for (const list of Map.groupBy(ways.filter((w) => w.found), (w) => w.key).values()) {
    if (list.length < 2) continue;
    const trail = pheromone(list, search, o);
    if (trail.size === 0) continue;
    for (const w of list) {
      const next = search.find(w, (i, j, d) => d * (1 - o.pull * (trail.get(search.link(i, j)) ?? 0)), 1 - o.pull);
      if (next === undefined) continue;
      w.seq = next.seq;
      w.ids = next.ids;
    }
  }
}

/** This function makes the router `ants` (NAT-007). The ants start from the shortest way of each edge, with no discount. */
export function antsRouter(options: Partial<AntOptions> & { readonly name: string; readonly rule?: GroupRule; readonly maxNodes?: number }): Router {
  return sharedRouter({ name: options.name, discount: 1, ...(options.rule === undefined ? {} : { rule: options.rule }), ...(options.maxNodes === undefined ? {} : { maxNodes: options.maxNodes }) }, undefined, {
    refine: (ways, search) => antWays(ways, search, options),
  });
}

/**
 * The router strategy `ants` (NAT-007), with the rule `byCollection` of `shared`. It is not a built-in router, so the benchmark and the hashes of `ROUTERS` do not change.
 * A screen module or a consumer adds it to a registry.
 */
export const antsStrategy: Strategy<"router", AntOptions> = defineStrategy({
  step: "router",
  name: "ants",
  describe: "Ant colony router (NAT-007). The ants of a collection walk the corner graph, short walks leave more pheromone, and the edges take the ways with the most of it.",
  defaults: { ...ANT_DEFAULTS },
  schema: ANT_SCHEMA,
  maxNodes: 2_000,
  run: (graph: Graph, o: Readonly<AntOptions>): Result => antsRouter({ ...o, name: "ants", rule: byCollection }).route(graph),
});

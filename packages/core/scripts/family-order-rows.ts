/**
 * This module makes the record `family-order/1`: the order of the routers on each corpus family.
 * A family shows something new when the order of the routers on it differs from their order on each family before it.
 *
 * The rule, from before the first read:
 * 1. The mark of a router on a board is its rank for each measure of `ORDER_MEASURES`, minus the middle rank. The best rank is the lowest.
 * 2. The order of a family is the mean of these marks over the seeds. The distance of two families is 1 minus the cosine of their orders, thus from 0 to 2.
 * 3. A candidate goes in when its distance to the nearest family is above `limit` and above its own noise.
 *    `limit` is the median distance of a family of today to its nearest family. The noise is the distance of the two halves of the seeds.
 * 4. The candidates go in from the farthest to the nearest. A candidate that went in is a family for the next one.
 */
import { median, ranks } from "@mark1russell7/rigor-statistics";
import { checkProperties } from "../src/bench/properties.ts";
import { measureQuality } from "../src/bench/quality.ts";
import type { HighwaysFamily } from "../src/families/index.ts";
import { createFamilyRegistry, type DimensionValues } from "../src/families/index.ts";
import type { Graph, Router } from "../src/model.ts";
import { ALL_STRATEGIES } from "../src/strategies/opt-in.ts";
import { asRouter, listStrategies } from "../src/strategies/model.ts";

/** The command that writes the record again. */
export const REGENERATE = "node packages/core/scripts/family-order.ts packages/core/scripts/data/family-order/record.json";
/** The version of the record. */
export const SCHEMA = "family-order/1";
/** The measures of the order. A smaller value is better for each one. */
export const ORDER_MEASURES = ["breaks", "crossings", "ink", "bends", "detour"] as const;
/** The count of the seeds of each family in the record. The even seeds and the odd seeds are the two halves. */
export const SEEDS = 20;

/** The routers of the order: each router of `ALL_STRATEGIES` but `portfolio`, which takes the routes of the others. */
export const ORDER_ROUTERS: readonly { readonly name: string; readonly router: Router }[] = listStrategies(ALL_STRATEGIES, "router")
  .filter((s) => s.name !== "portfolio")
  .map((s) => ({ name: s.name, router: asRouter(s) }));

/** This function gives the routers of a record by their names. A new router is not in an old record, so a read against the record leaves it out. */
export function routersOf(names: readonly string[]): Router[] {
  return names.map((name) => {
    const found = ORDER_ROUTERS.find((r) => r.name === name);
    if (found === undefined) throw new RangeError(`No router ${name}. Make the record again: ${REGENERATE}`);
    return found.router;
  });
}

/** The order of the routers: one mark for each measure and router, with the routers of a measure next to each other. */
export type Order = readonly number[];

/** This function gives the value of each measure of `ORDER_MEASURES` for one router on one board. */
export function readRouter(graph: Graph, router: Router): number[] {
  const result = router.route(graph);
  const q = measureQuality(graph, result);
  return [checkProperties(graph, result, Number.MAX_SAFE_INTEGER).length, q.crossings, q.ink, q.bends, q.detour];
}

/** This function gives the marks of the values of one measure: the ranks minus the middle rank. Values that differ by less than one part in a million are a tie. */
export function marksOf(values: readonly number[]): number[] {
  const middle = (values.length + 1) / 2;
  return ranks(values.map((v) => Number(v.toPrecision(6)))).map((r) => r - middle);
}

/** This function gives the order of the routers on one board. */
export function boardOrder(graph: Graph, routers: readonly Router[]): Order {
  const reads = routers.map((r) => readRouter(graph, r));
  return ORDER_MEASURES.flatMap((_, m) => marksOf(reads.map((r) => r[m]!)));
}

/** This function gives the mean of some orders. */
export function meanOrder(orders: readonly Order[]): number[] {
  return orders[0]!.map((_, i) => orders.reduce((s, o) => s + o[i]!, 0) / orders.length);
}

/** This function gives the distance of two orders: 1 minus their cosine. An order with no difference between the routers has no direction, so its distance is `NaN`. Two orders of different routers have no distance, and the function throws. */
export function orderDistance(a: Order, b: Order): number {
  if (a.length !== b.length) throw new RangeError(`The orders have ${a.length} and ${b.length} marks.`);
  let [ab, aa, bb] = [0, 0, 0];
  a.forEach((v, i) => {
    ab += v * b[i]!;
    aa += v * v;
    bb += b[i]! * b[i]!;
  });
  return aa === 0 || bb === 0 ? Number.NaN : 1 - ab / Math.sqrt(aa * bb);
}

/** The read of one family: its order, its noise and the order of the seeds. */
export interface FamilyRead {
  readonly family: string;
  readonly order: Order;
  /** The distance between the order of the even seeds and the order of the odd seeds. */
  readonly noise: number;
}

/** This function reads the order of the routers on the first seeds of a family. */
export function readFamily(family: HighwaysFamily, routers: readonly Router[], options: { readonly seeds?: number; readonly dims?: DimensionValues } = {}): FamilyRead {
  const registry = createFamilyRegistry([family]);
  const orders = Array.from({ length: options.seeds ?? SEEDS }, (_, seed) => boardOrder(registry.generate(family.name, seed, options.dims ?? {}).graph, routers));
  const half = (odd: number): Order => meanOrder(orders.filter((_, seed) => seed % 2 === odd));
  return { family: family.name, order: meanOrder(orders), noise: orders.length < 2 ? Number.NaN : orderDistance(half(0), half(1)) };
}

/** The nearest family of an order, and its distance. */
export interface Nearest {
  readonly nearest: string;
  readonly distance: number;
}

/** This function gives the nearest family of an order. A family with no direction is not a neighbour. An order with no direction tells nothing about the routers, so its distance is 0 and it stays out. */
export function nearestOf(order: Order, reads: readonly FamilyRead[]): Nearest {
  if (order.every((v) => v === 0)) return { nearest: "", distance: 0 };
  let best: Nearest = { nearest: "", distance: Number.POSITIVE_INFINITY };
  for (const r of reads) {
    const distance = orderDistance(order, r.order);
    if (distance < best.distance) best = { nearest: r.family, distance };
  }
  return best;
}

/** This function gives the limit of rule 3: the median distance of a family to the nearest other family. */
export function noveltyLimit(reads: readonly FamilyRead[]): number {
  return median(reads.map((r) => nearestOf(r.order, reads.filter((o) => o !== r)).distance));
}

/** The place of a candidate: the distances, and the answer of the rule. */
export interface Placed extends Nearest {
  readonly family: string;
  readonly noise: number;
  readonly in: boolean;
}

/** This function applies the rules 3 and 4 to the candidates. The list has the candidates that go in first, then the others, each part from the farthest to the nearest. */
export function placeCandidates(today: readonly FamilyRead[], candidates: readonly FamilyRead[], limit: number): Placed[] {
  const known = [...today];
  const left = [...candidates];
  const out: Placed[] = [];
  const rows = (): Placed[] =>
    left
      .map((c) => ({ family: c.family, ...nearestOf(c.order, known), noise: c.noise }))
      .map((r) => ({ ...r, in: r.distance > limit && r.distance > r.noise }))
      .sort((a, b) => b.distance - a.distance);
  for (;;) {
    const next = rows().find((r) => r.in);
    if (next === undefined) return [...out, ...rows()];
    out.push(next);
    const at = left.findIndex((c) => c.family === next.family);
    known.push(left[at]!);
    left.splice(at, 1);
  }
}

/** The largest count of families that go in with batch 9. The list of `placeCandidates` starts with the farthest ones. */
export const BATCH_SIZE = 8;
/** The largest count of families that go in with batch 10. */
export const BATCH_10_SIZE = 3;

/** One family of the record: its read, and its nearest family of today. */
export interface OrderRow extends FamilyRead, Nearest {}

/** The record of a batch. The reads hold the routers of one version, so the record tells why each family went in on that day. */
export interface OrderRecord {
  readonly schema: typeof SCHEMA;
  readonly regenerate: string;
  /** The version of the package `@mark1russell7/highways` of the read. */
  readonly version: string;
  readonly seeds: number;
  readonly measures: readonly string[];
  readonly routers: readonly string[];
  readonly limit: number;
  readonly today: readonly OrderRow[];
  readonly candidates: readonly FamilyRead[];
  readonly placed: readonly Placed[];
  /** The families that go in with the batch. */
  readonly batch: readonly string[];
}

/** This function gives a number with four digits after the point. */
export const round4 = (v: number): number => Number(v.toFixed(4));

/** This function gives a read with four digits after the point. The rule reads only such numbers, so a test applies it again to the file. */
const rounded = (r: FamilyRead): FamilyRead => ({ family: r.family, noise: round4(r.noise), order: r.order.map(round4) });

/** This function gives the limit, the places and the batch of the reads. */
export function decide(today: readonly FamilyRead[], candidates: readonly FamilyRead[], size: number = BATCH_SIZE): Pick<OrderRecord, "limit" | "today" | "placed" | "batch"> {
  const limit = round4(noveltyLimit(today));
  const near = <T extends Nearest>(n: T): T => ({ ...n, distance: round4(n.distance) });
  const placed = placeCandidates(today, candidates, limit);
  return {
    limit,
    today: today.map((r) => ({ ...near(nearestOf(r.order, today.filter((o) => o !== r))), ...r })),
    placed: placed.map(near),
    batch: placed.filter((p) => p.in).slice(0, size).map((p) => p.family),
  };
}

/** This function makes the record of the families of today and the candidates. */
export function orderRecord(today: readonly HighwaysFamily[], candidates: readonly HighwaysFamily[], version: string, log: (line: string) => void = () => {}): OrderRecord {
  const routers = ORDER_ROUTERS.map((r) => r.router);
  const read = (f: HighwaysFamily): FamilyRead => {
    log(f.name);
    return rounded(readFamily(f, routers));
  };
  const reads = candidates.map(read);
  return { schema: SCHEMA, regenerate: REGENERATE, version, seeds: SEEDS, measures: ORDER_MEASURES, routers: ORDER_ROUTERS.map((r) => r.name), ...decide(today.map(read), reads), candidates: reads };
}

/** The command that writes the record of batch 10 again. */
export const REGENERATE_10 = "node packages/core/scripts/family-order.ts packages/core/scripts/data/family-order/batch-10.json 10";

/**
 * This function makes the record of the batch after `before`. The families of today are the ones of `before` and the batch that it put in.
 * Their reads come from `before`, and only the candidates get a new read, with the same routers. Thus two records have the same scale.
 */
export function nextRecord(before: OrderRecord, candidates: readonly HighwaysFamily[], version: string, size: number, log: (line: string) => void = () => {}): OrderRecord {
  const routers = routersOf(before.routers);
  const reads = candidates.map((f) => {
    log(f.name);
    return rounded(readFamily(f, routers));
  });
  return { schema: SCHEMA, regenerate: REGENERATE_10, version, seeds: SEEDS, measures: ORDER_MEASURES, routers: before.routers, ...decide(readsAfter(before), reads, size), candidates: reads };
}

/** This function gives the reads of the families that are in the generator after a record: its families of today, then its batch. */
export function readsAfter(record: OrderRecord): FamilyRead[] {
  const plain = ({ family, noise, order }: FamilyRead): FamilyRead => ({ family, noise, order });
  return [...record.today.map(plain), ...record.batch.map((name) => plain(record.candidates.find((c) => c.family === name)!))];
}

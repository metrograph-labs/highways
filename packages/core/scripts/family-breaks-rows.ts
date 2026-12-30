/**
 * This module makes the record `family-breaks/1`: the count of the boards of a family on which a router breaks a hard rule.
 * The rules are the ones of `checkProperties`, and the boards are the first seeds of each family at its defaults.
 *
 * The predictions of batch 10, from before the first read:
 * 1. The limit of the order record is at most 0.091, the limit of batch 9. More families give a nearer neighbour.
 * 2. `random-blocks` goes in.
 * 3. `macro-pins` goes in, and it is the farthest candidate. No family has pins on each side of many blocks.
 * 4. `uneven-gaps` stays out. Its nearest family is `packed-grid` or `bricks`.
 * 5. `corners` breaks a hard rule on 10 or more of the 20 boards of `treemap`. A cut of 8 units is thinner than its free space.
 * 6. `shared` breaks no hard rule on the 20 boards of `random-blocks`.
 *
 * The first read was at the first defaults of each candidate, where a cut of `treemap` was 8 units wide. Its record is `data/family-order/batch-10-first.json`:
 * 1. Wrong. The limit is 0.1154, because the families of batch 9 are far from each other.
 * 2. Wrong at the first defaults, with the distance 0.0953. The family went in after a search for its defaults.
 * 3. Wrong. Its distance was 0.0942, and it was the nearest of the four best candidates. It also went in after a search.
 * 4. Right. Its distance was 0.0944. After its search it is above the limit, and it stays out only because a batch has 3 families.
 * 5. Wrong. The record has 0 boards for `corners`, at the final defaults with a cut of 1 unit.
 * 6. Right. The record has 0 boards for `shared`.
 */
import { checkProperties } from "../src/bench/properties.ts";
import type { HighwaysFamily } from "../src/families/index.ts";
import { createFamilyRegistry } from "../src/families/index.ts";
import type { Router } from "../src/model.ts";
import { SEEDS } from "./family-order-rows.ts";

/** The command that writes the record again. */
export const REGENERATE = "node packages/core/scripts/family-breaks.ts packages/core/scripts/data/family-breaks/record.json";
/** The version of the record. */
export const SCHEMA = "family-breaks/1";

/** The counts of one router on the boards of one family. */
export interface BreakRow {
  readonly family: string;
  readonly router: string;
  /** The count of the boards with one broken rule or more. */
  readonly boards: number;
  /** The count of the routes that break a rule, over all boards. */
  readonly routes: number;
  /** The count of the boards for each rule that breaks. */
  readonly rules: Readonly<Record<string, number>>;
}

/** The record of the broken rules. */
export interface BreaksRecord {
  readonly schema: typeof SCHEMA;
  readonly regenerate: string;
  /** The version of the package `@mark1russell7/highways` of the read. */
  readonly version: string;
  /** The count of the boards of each family. */
  readonly seeds: number;
  /** The mean count of the edges of a board of each family. */
  readonly edges: Readonly<Record<string, number>>;
  /** The count of the boards of each family that one router or more breaks. */
  readonly any: Readonly<Record<string, number>>;
  readonly rows: readonly BreakRow[];
}

/** This function counts the boards of a family on which each router breaks a hard rule. It also gives the count of the boards that one router or more breaks. */
export function readBreaks(family: HighwaysFamily, routers: readonly Router[], seeds: number = SEEDS): { rows: BreakRow[]; edges: number; any: number } {
  const registry = createFamilyRegistry([family]);
  const graphs = Array.from({ length: seeds }, (_, seed) => registry.generate(family.name, seed).graph);
  const broken = new Set<number>();
  const rows = routers.map((router): BreakRow => {
    const lists = graphs.map((g) => checkProperties(g, router.route(g), Number.MAX_SAFE_INTEGER));
    const rules: Record<string, number> = {};
    lists.forEach((list, seed) => {
      if (list.length > 0) broken.add(seed);
      for (const rule of new Set(list.map((v) => v.rule))) rules[rule] = (rules[rule] ?? 0) + 1;
    });
    return { family: family.name, router: router.name, boards: lists.filter((l) => l.length > 0).length, routes: lists.reduce((s, l) => s + new Set(l.map((v) => v.edge)).size, 0), rules };
  });
  return { rows, edges: graphs.reduce((s, g) => s + g.edges.length, 0) / seeds, any: broken.size };
}

/** This function makes the record. A row with 0 boards is in it too, so a reader sees each router that keeps the rules. */
export function breaksRecord(families: readonly HighwaysFamily[], routers: readonly Router[], version: string, log: (line: string) => void = () => {}): BreaksRecord {
  const reads = families.map((f) => {
    log(f.name);
    return { name: f.name, ...readBreaks(f, routers) };
  });
  return {
    schema: SCHEMA,
    regenerate: REGENERATE,
    version,
    seeds: SEEDS,
    edges: Object.fromEntries(reads.map((r) => [r.name, r.edges])),
    any: Object.fromEntries(reads.map((r) => [r.name, r.any])),
    rows: reads.flatMap((r) => r.rows),
  };
}

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BATCH_10 } from "../src/families/batch-10.ts";
import { BATCH_9, SNARE } from "../src/families/batch-9.ts";
import { COVERAGE_FAMILIES, HIGHWAYS_FAMILIES } from "../src/families/index.ts";
import { readBreaks, type BreaksRecord } from "./family-breaks-rows.ts";
import { CANDIDATES, CANDIDATES_10, STAYED_OUT } from "./family-candidates.ts";
import { dimsOf, familySpace, hardRecord, MAX_SIZE, MIN_EDGES, readCase, SEARCH_SEEDS, type HardRecord } from "./family-hard-rows.ts";
import { BATCH_10_SIZE, decide, marksOf, nearestOf, noveltyLimit, ORDER_MEASURES, ORDER_ROUTERS, orderDistance, placeCandidates, readFamily, readsAfter, routersOf, SEEDS, type FamilyRead, type OrderRecord } from "./family-order-rows.ts";

const load = <T>(name: string, file = "record"): T => JSON.parse(readFileSync(new URL(`data/${name}/${file}.json`, import.meta.url), "utf8")) as T;
const order = load<OrderRecord>("family-order");
const hard = load<HardRecord>("family-hard");
const next = load<OrderRecord>("family-order", "batch-10");
const first = load<OrderRecord>("family-order", "batch-10-first");
const breaks = load<BreaksRecord>("family-breaks");
const read = (family: string, ...marks: number[]): FamilyRead => ({ family, order: marks, noise: 0.01 });
/** The record with the first routers only: the marks of a measure are next to each other, so each measure keeps its first marks. */
const firstRouters = (r: OrderRecord, count: number): Pick<OrderRecord, "today" | "routers"> => ({
  routers: r.routers.slice(0, count),
  today: r.today.map((f) => ({ ...f, order: f.order.filter((_, i) => i % r.routers.length < count) })),
});

describe("the order of the routers on a family", () => {
  it("gives the ranks minus the middle rank, and one rank to equal values", () => {
    expect(marksOf([30, 10, 20])).toEqual([1, -1, 0]);
    expect(marksOf([5, 5, 1])).toEqual([0.5, 0.5, -1]);
    expect(marksOf([1, 1 + 1e-9])).toEqual([0, 0]);
  });

  it("has a distance of 0 for one order at two scales, 1 for orders with nothing in common and 2 for the reverse", () => {
    expect(orderDistance([1, 0, -1], [2, 0, -2])).toBeCloseTo(0, 12);
    expect(orderDistance([1, -1, 0, 0], [0, 0, 1, -1])).toBe(1);
    expect(orderDistance([1, 0, -1], [-1, 0, 1])).toBeCloseTo(2, 12);
    expect(orderDistance([0, 0], [1, -1])).toBeNaN();
    expect(() => orderDistance([0, 0], [1])).toThrow(RangeError);
    expect(() => routersOf(["no-router"])).toThrow("No router no-router");
  });

  it("puts in the farthest candidate first, and its near copy stays out", () => {
    const today = [read("a", 1, 0, -1, 0), read("b", 1, 0.2, -1, -0.2), read("c", 0.8, 0.2, -1, 0)];
    const limit = noveltyLimit(today);
    const placed = placeCandidates(today, [read("copy", 0, 1.01, 0, -1), read("far", 0, 1, 0, -1), read("same", 1, 0.01, -1, 0)], limit);
    expect(placed.filter((p) => p.in).map((p) => p.family)).toHaveLength(1);
    // The copy is a little farther from today than its twin, so it goes in and the twin stays out.
    expect(new Map(placed.map((p) => [p.family, p.nearest]))).toEqual(new Map([["copy", "b"], ["far", "copy"], ["same", "a"]]));
  });

  it("keeps a candidate out when its own noise is above its distance", () => {
    const today = [read("a", 1, 0, -1), read("b", 1, 0.1, -1.1)];
    const noisy = { ...read("noisy", 0, 1, -1), noise: 3 };
    expect(placeCandidates(today, [noisy], 0.01).map((p) => p.in)).toEqual([false]);
  });

  it("keeps a candidate out when each router has the same marks on it", () => {
    const today = [read("a", 1, 0, -1), read("b", 1, 0.1, -1.1)];
    expect(placeCandidates(today, [read("flat", 0, 0, 0)], 0.01)).toEqual([{ family: "flat", nearest: "", distance: 0, noise: 0.01, in: false }]);
  });
});

describe("the record of batch 9", () => {
  it("follows from its own reads: the limit, the places and the batch", () => {
    const again = decide(order.today, order.candidates);
    expect({ limit: order.limit, placed: order.placed, batch: order.batch, today: order.today }).toEqual(again);
    expect([order.seeds, order.measures, order.routers.length]).toEqual([SEEDS, [...ORDER_MEASURES], 21]);
  });

  it("has each family of batch 9 in its batch, in the order of the list, and each other candidate outside the generator", () => {
    expect(BATCH_9.map((f) => f.name)).toEqual(order.batch);
    const out = order.placed.map((p) => p.family).filter((f) => !order.batch.includes(f));
    // A candidate that stayed out can go in with a later batch.
    const names = HIGHWAYS_FAMILIES.map((f) => f.name);
    expect(out.filter((f) => names.includes(f))).toEqual(["random-blocks"]);
    expect(out.filter((f) => !names.includes(f)).filter((f) => !STAYED_OUT.some((s) => s.name === f))).toEqual([]);
    expect(order.today.map((r) => r.family)).toEqual(names.slice(0, 37));
  });

  it("reads the boards of its day for `random-blocks`, whose defaults changed with batch 10", () => {
    expect(CANDIDATES.map((f) => f.name).sort()).toEqual(order.candidates.map((r) => r.family).sort());
    const now = readFamily(CANDIDATES.find((f) => f.name === "random-blocks")!, routersOf(order.routers));
    expect(orderDistance(now.order, order.candidates.find((r) => r.family === "random-blocks")!.order)).toBeLessThan(0.001);
  }, 60_000);

  it("still holds for the routers of today: `snare` is above the limit on the 20 seeds", () => {
    // The slice has only the farthest family. Its boards are small, and a change of a router does not take it below the limit by chance.
    const now = readFamily(SNARE, routersOf(order.routers));
    expect(nearestOf(now.order, order.today).distance).toBeGreaterThan(order.limit);
  });
});

describe("the record of batch 10", () => {
  it("follows from its own reads, and its families of today are the ones of batch 9 with the same reads", () => {
    const again = decide(next.today, next.candidates, BATCH_10_SIZE);
    expect({ limit: next.limit, placed: next.placed, batch: next.batch, today: next.today }).toEqual(again);
    const plain = next.today.map(({ family, noise, order: marks }) => ({ family, noise, order: marks }));
    expect(plain).toEqual(readsAfter(order));
    expect(next.routers).toEqual(order.routers);
  });

  it("put no candidate in at the first read, and the limit did not change after the search", () => {
    expect(decide(first.today, first.candidates, BATCH_10_SIZE)).toEqual({ limit: first.limit, placed: first.placed, batch: [], today: first.today });
    expect([first.limit, first.today]).toEqual([next.limit, next.today]);
    expect(first.placed.slice(0, 4).map((p) => [p.family, p.distance])).toEqual([["treemap", 0.0957], ["random-blocks", 0.0953], ["uneven-gaps", 0.0944], ["macro-pins", 0.0942]]);
  });

  it("has each family of batch 10 in its batch, in the order of the list, and each other candidate outside the generator", () => {
    expect(BATCH_10.map((f) => f.name)).toEqual(next.batch);
    const names = HIGHWAYS_FAMILIES.map((f) => f.name);
    expect(names.slice(-3)).toEqual(next.batch);
    expect(next.today.map((r) => r.family)).toEqual(names.slice(0, 45));
    expect(next.placed.map((p) => p.family).filter((f) => !next.batch.includes(f)).sort()).toEqual(STAYED_OUT.map((f) => f.name).sort());
  });

  it("still holds for the generators of today: each family of the batch is above the limit", () => {
    // Five seeds and the farthest families keep the test short. A change of a generator that makes a board plain takes its family below the limit.
    for (const family of BATCH_10) expect(nearestOf(readFamily(family, routersOf(next.routers), { seeds: 5 }).order, next.today).distance, family.name).toBeGreaterThan(next.limit);
  }, 60_000);

  it("has the defaults of a search on other seeds, with 10% of blocks or more for `random-blocks`", () => {
    for (const family of [...BATCH_10, STAYED_OUT.find((f) => f.name === "uneven-gaps")!]) {
      const search = load<HardRecord>("family-hard", family.name);
      const best = search.rows.filter((r) => r.status === "feasible" && (family.name !== "random-blocks" || Number(r.dims["blocked"]) >= 10)).sort((a, b) => b.distance! - a.distance!)[0]!;
      expect(Object.fromEntries(family.dimensions.map((d) => [d.name, d.default])), family.name).toEqual(best.dims);
      expect([search.rows.length, Math.min(...search.seeds)]).toEqual([400, 100]);
      expect(next.placed.find((p) => p.family === family.name)!.distance, family.name).toBeLessThan(best.distance!);
    }
  });
});

describe("the record of the broken rules", () => {
  it("has a row for each candidate of batch 10 and each router, and only `straight` and `plugs` break a rule on the batch", () => {
    expect(breaks.rows.map((r) => `${r.family} ${r.router}`)).toEqual(CANDIDATES_10.flatMap((f) => ORDER_ROUTERS.map((r) => `${f.name} ${r.name}`)));
    const batch = breaks.rows.filter((r) => next.batch.includes(r.family) && r.boards > 0).map((r) => [r.family, r.router, r.boards]);
    expect(batch).toEqual([
      ["treemap", "straight", 20],
      ["treemap", "plugs", 20],
      ["random-blocks", "straight", 20],
      ["random-blocks", "plugs", 20],
    ]);
  });

  it("still holds for the routers of today on the first boards of each family", () => {
    const some = ORDER_ROUTERS.filter((r) => ["straight", "corners", "shared", "sections"].includes(r.name)).map((r) => ({ ...r.router, name: r.name }));
    for (const family of BATCH_10) {
      const { rows } = readBreaks(family, some, 3);
      for (const row of rows) expect(row.boards > 0, `${row.family} ${row.router}`).toBe(breaks.rows.find((r) => r.family === row.family && r.router === row.router)!.boards > 0);
    }
  });
});

describe("the search for a hard case", () => {
  it("has a row for each evaluation, and the defaults of `snare` are its best row", () => {
    expect(hard.rows).toHaveLength(400);
    expect(hard.rows.map((r) => r.index)).toEqual(hard.rows.map((_, i) => i));
    const feasible = hard.rows.filter((r) => r.status === "feasible");
    expect(hard.best.distance).toBe(Math.max(...feasible.map((r) => r.distance!)));
    expect(Object.fromEntries(SNARE.dimensions.map((d) => [d.name, d.default]))).toEqual(hard.best.dims);
    for (const r of feasible) expect(r.size!, `row ${r.index}`).toBeLessThanOrEqual(MAX_SIZE);
  });

  it("reads other seeds than the record of the order, so the order record tests the best case again", () => {
    expect(Math.min(...SEARCH_SEEDS)).toBeGreaterThanOrEqual(order.seeds);
    expect(order.placed.find((p) => p.family === hard.family)!.distance).toBeGreaterThan(order.limit);
  });

  it("makes a space with the range of each dimension, also of a dimension with named values", () => {
    for (const f of COVERAGE_FAMILIES) {
      const params = familySpace(f).stages.map((s) => s.options[0]!.params![0]!);
      expect(params.map((p) => [p.name, p.kind, p.default])).toEqual(f.dimensions.map((d) => [d.name, d.kind, d.default]));
    }
    const config = { space: "family.reversal", stages: { lines: { option: "value", params: { lines: 4 } }, gap: { option: "value", params: { gap: 9 } } } };
    expect(dimsOf(config)).toEqual({ lines: 4, gap: 9 });
  });

  it("gives the same rows two times, and no route to a case with few edges", () => {
    // Four routers are sufficient here, and they keep the test short.
    const few4 = firstRouters(order, 4);
    const [a, b] = [hardRecord(SNARE, few4, 6), hardRecord(SNARE, few4, 6)];
    expect(a).toEqual(b);
    const few = readCase(SNARE, { edges: 1 }, order.today, [{ name: "never", route: () => { throw new Error("no route"); } }]);
    expect(few.breaks).toEqual(["few-edges"]);
    expect(MIN_EDGES).toBeGreaterThan(1);
  });
});

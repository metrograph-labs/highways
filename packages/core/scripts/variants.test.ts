import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { SCREEN_V1, screenInputs } from "../src/bench/screen/set.ts";
import { census } from "../src/census.test-util.ts";
import type { Graph } from "../src/model.ts";
import { KEYED_STRATEGIES } from "../src/strategies/index.ts";
import { defineStrategy, listStrategies, type AnyStrategy } from "../src/strategies/model.ts";
import { variantsOf } from "../src/variants/index.ts";
import { countRows, GATE_STEPS, gateRecord, gateStep, REGENERATE, SCHEMA, visibleHash, type VariantRow } from "./variants-rows.ts";

/** The record on disk. */
const record = JSON.parse(readFileSync(new URL("./data/variants/record.json", import.meta.url), "utf8")) as Omit<ReturnType<typeof gateRecord>, "rows"> & { rows: VariantRow[] };
const strategiesOf = (step: (typeof GATE_STEPS)[number]): readonly AnyStrategy[] => listStrategies(KEYED_STRATEGIES, step) as readonly AnyStrategy[];
const boards = screenInputs(SCREEN_V1).map((input) => ({ id: input.id, graph: inputGraph(input) }));

const point = (x: number, y: number) => ({ x, y });
const graph: Graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 10, h: 10 } },
    { id: "b", box: { x: 100, y: 0, w: 10, h: 10 } },
    { id: "c", box: { x: 0, y: 300, w: 10, h: 10 } },
  ],
  edges: [
    { id: "far", source: { node: "a" }, target: { node: "c" } },
    { id: "near", source: { node: "a" }, target: { node: "b" } },
  ],
};
/** A router that draws each edge as one point, from a function of its place in the order of the edges. */
const toy = (name: string, y: (i: number) => number): AnyStrategy =>
  defineStrategy({
    step: "router",
    name,
    describe: "A toy.",
    defaults: {},
    run: (g: Graph) => ({ routes: g.edges.map((e, i) => ({ edge: e.id, points: [point(0, y(i))] })) }),
  }) as unknown as AnyStrategy;

describe("the record variant-gate/1", () => {
  it("holds a row for each variant of each strategy", () => {
    expect(record.schema).toBe(SCHEMA);
    expect(record.boards).toEqual(boards.map((b) => b.id));
    for (const step of GATE_STEPS) {
      const want = strategiesOf(step).flatMap((s) => variantsOf(s).map((v) => v.strategy.name));
      const got = record.rows.filter((r) => r.step === step).map((r) => r.id);
      expect([...got].sort(), `The record is stale. Write it again with: ${REGENERATE}`).toEqual([...want].sort());
      expect(record.steps.find((s) => s.step === step)!.operators).toBe(strategiesOf(step).length);
    }
  });

  it("holds the counts of its rows", () => {
    expect(record.total).toEqual(countRows(record.rows));
    for (const s of record.steps) expect(s).toMatchObject(countRows(record.rows.filter((r) => r.step === s.step)));
  });

  it("equals a fresh gate of the grouping rules", () => {
    // The rule quadtree gives the groups of hub-springs on each board, so the part holds the three verdicts and a variant of another operator.
    const part = census(strategiesOf("group").map((s) => s.name), ["hub-springs", "leiden", "lines", "quadtree"]);
    const fresh = gateStep("group", strategiesOf("group").filter((s) => part.includes(s.name)), boards);
    expect(fresh.rows, `The record is stale. Write it again with: ${REGENERATE}`).toEqual(record.rows.filter((r) => r.step === "group" && part.includes(r.operator)));
  }, 60_000);

  it("counts a distinct variant only when its own operator differs on a board", () => {
    for (const r of record.rows.filter((r) => r.verdict === "distinct")) expect(r.boards, r.id).toBeGreaterThan(0);
  });
});

describe("gateStep", () => {
  const rows = (...list: AnyStrategy[]): Record<string, VariantRow> => Object.fromEntries(gateStep("router", list, [{ id: "one", graph }]).rows.map((r) => [r.id, r]));

  it("refuses a variant with the output of its operator", () => {
    const got = rows(toy("flat", () => 1));
    expect(got["flat+short"]).toMatchObject({ verdict: "same", boards: 0 });
  });

  it("accepts a variant with a new output, and marks the second one with that output", () => {
    // The edge `far` is first in the input, so `long` keeps the output and `short` changes it.
    const got = rows(toy("order", (i) => i));
    expect(got["order+long"]!.verdict).toBe("same");
    expect(got["order+short"]).toMatchObject({ verdict: "distinct", boards: 1 });
  });

  it("refuses a variant with the output of another operator", () => {
    const got = rows(
      toy("order", (i) => i),
      toy("turned", (i) => 1 - i),
    );
    expect(got["order+short"]!.verdict).toBe("same");
  });

  it("gives no read for a strategy that throws", () => {
    const got = rows(
      toy("bad", () => {
        throw new Error("no");
      }),
    );
    expect(got["bad+short"]).toMatchObject({ verdict: "no-read", missing: ["one"] });
  });
});

describe("visibleHash", () => {
  it("does not read the order of the routes", () => {
    const flat = toy("flat", () => 1);
    expect(visibleHash(flat, { ...graph, edges: [...graph.edges].reverse() })).toBe(visibleHash(flat, graph));
  });
});

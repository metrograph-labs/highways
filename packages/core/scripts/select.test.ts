import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCREEN_V3_HELD_OUT } from "../src/bench/screen/set.ts";
import { census } from "../src/census.test-util.ts";
import type { Graph } from "../src/model.ts";
import { readTimes } from "./portfolio-sets.ts";
import {
  bestSplit,
  costAt,
  FEATURES,
  foldsOf,
  greedyMembers,
  HYPOTHESES,
  nearestBoards,
  pickers,
  pickValue,
  POOL,
  SCHEMA,
  selectBoard,
  selectFeatures,
  selectInputs,
  testHypothesis,
  thresholdsOf,
  withinBudget,
  type SelectBoard,
} from "./select-rows.ts";
import { loadSelectRecord, REPORT_PATH, selectReport, type SelectReport } from "./select.ts";

const record = loadSelectRecord();
const saved = JSON.parse(readFileSync(REPORT_PATH, "utf8")) as SelectReport;

/** This function gives a made-up board with one feature value, which is the node count, and the runs of the members. */
const board = (id: string, value: number, base: number, runs: (number | null)[], more: Partial<SelectBoard> = {}): SelectBoard => ({
  id,
  family: id,
  member: 0,
  part: "known",
  nodes: 100,
  features: FEATURES.map((_, i) => (i === 0 ? value : 0)),
  base,
  b1: { collection: runs, all: runs },
  arms: {},
  ...more,
});

describe("the features of a board", () => {
  const box = (id: string, x: number, y: number) => ({ id, box: { x, y, w: 10, h: 10 } });
  const edge = (id: string, a: string, b: string, key?: string) => ({ id, source: { node: a }, target: { node: b }, ...(key === undefined ? {} : { data: { collection: key } }) });
  const graph: Graph = {
    nodes: [box("a", 0, 0), box("b", 90, 0), box("c", 0, 90), box("d", 40, 50)],
    edges: [edge("1", "a", "b", "k"), edge("2", "b", "c", "k"), edge("3", "c", "a", "k"), edge("4", "a", "d", "k"), edge("5", "d", "a")],
  };
  const of = (name: string, g: Graph = graph): number => selectFeatures(g)[FEATURES.indexOf(name)]!;

  it("reads the keys, the density, the triangles, the grid and the hub", () => {
    expect(selectFeatures(graph)).toHaveLength(FEATURES.length);
    expect([of("groups"), of("groupMedian"), of("denseShare")]).toEqual([1, 4, 0.8]);
    expect(of("nodeDensity")).toBe(0.04);
    // The triangle a, b, c closes 3 of the 5 pairs of edges at one node.
    expect(of("clustering")).toBe(0.6);
    // Only `a` has a box in its row and a box in its column.
    expect(of("gridRegularity")).toBe(0.25);
    expect(of("hubShare")).toBe(0.8);
  });

  it("does not change when the board moves or the ids change", () => {
    const moved: Graph = {
      nodes: graph.nodes.map((v) => ({ ...v, id: `n-${v.id}`, box: { ...v.box, x: v.box.x + 700, y: v.box.y - 300 } })),
      edges: graph.edges.map((e) => ({ ...e, id: `e-${e.id}`, source: { node: `n-${e.source.node}` }, target: { node: `n-${e.target.node}` } })),
    };
    expect(selectFeatures(moved)).toEqual(selectFeatures(graph));
  });

  it("gives finite values for a board with no edges", () => {
    for (const v of selectFeatures({ nodes: graph.nodes, edges: [] })) expect(Number.isFinite(v)).toBe(true);
  });
});

describe("the choice of the members", () => {
  const boards = [board("a", 1, 0.1, [0.5, null, 0.2]), board("b", 2, 0.1, [0.4, 0.2, null]), board("c", 9, 0.1, [null, 0.6, 0.2]), board("d", 10, 0.1, [0.1, 0.5, null])];

  it("falls back to the base when each run fails the guard", () => {
    expect(pickValue(boards[0]!, "all", [1])).toBe(0.1);
    expect(pickValue(boards[0]!, "all", [1, 0])).toBe(0.5);
  });

  it("adds the member with the largest gain, and stops when no member adds ink saved", () => {
    expect(greedyMembers(boards, "all", 1)).toEqual([1]);
    expect(greedyMembers(boards, "all", 3)).toEqual([1, 0]);
    expect(greedyMembers([], "all", 3)).toEqual([]);
  });

  it("finds the split of the feature that separates the winners", () => {
    const split = bestSplit(boards, "all", 1)!;
    expect(split).toEqual({ feature: "nodes", threshold: 5.5, below: [0], above: [1] });
  });

  it("reads the nearest train boards", () => {
    expect(nearestBoards(boards[0]!.features, boards, 2).map((b) => b.id)).toEqual(["a", "b"]);
    const near = pickers([...boards, ...boards, ...boards, ...boards], "all", 1).near;
    expect(near(board("x", 0, 0.1, []))).toEqual([0]);
    expect(near(board("y", 12, 0.1, []))).toEqual([1]);
  });

  it("thins the thresholds of a feature to 12", () => {
    expect(thresholdsOf([1, 1, 3])).toEqual([2]);
    expect(thresholdsOf(Array.from({ length: 200 }, (_, i) => i)).length).toBeLessThanOrEqual(12);
  });
});

describe("the time budget", () => {
  const times = { schema: "portfolio-times/3" as const, source: "test", sizes: [10, 20], ms: { a: { "10": 4, "20": 8 }, b: { "10": 1, "20": 2 } }, keyMs: { a: { "10": 1, "20": 2 } }, hashMs: {} };

  it("reads the cost on the line between two sizes, with the key of the output", () => {
    expect(costAt(times, "a", 10)).toBe(5);
    expect(costAt(times, "a", 15)).toBe(7.5);
    expect(costAt(times, "a", 30)).toBe(15);
    expect(costAt(times, "x", 15)).toBeUndefined();
  });

  it("gives the place of a member that does not fit to the next one", () => {
    expect(withinBudget([0, 1], ["a", "b"], 20, times, 5)).toEqual([1]);
    expect(withinBudget([0, 1], ["a", "b"], 20, times, 12)).toEqual([0, 1]);
    expect(withinBudget([0], ["x"], 20, times, 1000)).toEqual([]);
  });
});

describe("the splits", () => {
  it("keeps each test board out of its train boards", () => {
    for (const split of ["held-out", "family-out", "unseen"] as const) {
      for (const { train, test } of foldsOf(record.boards, split)) {
        const ids = new Set(train.map((b) => b.id));
        expect(test.length).toBeGreaterThan(0);
        expect(test.filter((b) => ids.has(b.id))).toEqual([]);
        expect(train.every((b) => b.part === "known" && !SCREEN_V3_HELD_OUT.includes(b.member))).toBe(true);
        if (split !== "held-out") expect(train.some((b) => test.some((t) => t.family === b.family))).toBe(false);
      }
    }
    expect(foldsOf(record.boards, "family-out")).toHaveLength(15);
  });

  it("scores a hypothesis with the side that it states, also when the data has the other side", () => {
    const h = { id: "h", arm: "arm", measure: "B1" as const, feature: "nodes", side: "below" as const };
    const at = (id: string, member: number, value: number, wins: boolean, part: "known" | "unseen" = "known"): SelectBoard =>
      board(id, value, 0, [], { member, part, arms: { shared: { B1: 0.2, R1: 0, stretch: 0 }, arm: { B1: wins ? 0.3 : 0.1, R1: 0, stretch: 0 } } });
    const world = (low: boolean): SelectBoard[] => [0, 1, 2, 7].flatMap((m) => [at(`l${m}`, m, m, low), at(`h${m}`, m, 20 + m, !low)]).concat([at("u", 0, 3, low, "unseen"), at("v", 0, 30, !low, "unseen")]);
    expect(testHypothesis(world(true), h)).toMatchObject({ holds: true, heldOut: { hit: 1, constant: 0.5 }, unseen: { hit: 1 } });
    expect(testHypothesis(world(false), h)).toMatchObject({ holds: false });
  });
});

describe("the record select/1", () => {
  it("has each board and each member of the pool", () => {
    expect(record.schema).toBe(SCHEMA);
    expect(record.pool, "The pool changed. Route the boards again with scripts/select.ts.").toEqual(POOL);
    expect(record.features).toEqual(FEATURES);
    expect(record.boards.map((b) => b.id)).toEqual(selectInputs().map((i) => i.id));
  });

  it("holds fresh features for each board", () => {
    const stale = selectInputs().filter((input, i) => JSON.stringify(selectFeatures(input.graph())) !== JSON.stringify(record.boards[i]!.features));
    expect(stale.map((i) => i.id)).toEqual([]);
  });

  it("holds fresh runs for its smallest families", { timeout: 60_000 }, () => {
    for (const id of census(["screen-v3/tiny-uniform/s0", "screen-v3/bipartite/s0"], ["screen-v3/tiny-uniform/s0"])) {
      const at = record.boards.findIndex((b) => b.id.startsWith(id.slice(0, id.lastIndexOf("/"))));
      expect(selectBoard(selectInputs()[at]!)).toEqual(record.boards[at]);
    }
  });

  it("gives the tables of the report", { timeout: 60_000 }, () => {
    expect(selectReport(record), "The report is stale. Write it again with: node packages/core/scripts/select.ts report").toEqual(saved);
    expect(saved.hypotheses).toHaveLength(HYPOTHESES.length);
    for (const time of POOL) expect(costAt(readTimes(), time, 40), `${time} has no time`).toBeDefined();
  });

  it("keeps each arm between the base and the oracle", () => {
    for (const r of saved.rows) for (const arm of ["flat", "band", "rule", "near"] as const) {
      expect(r.mean[arm]).toBeGreaterThanOrEqual(r.mean.shared);
      expect(r.mean[arm]).toBeLessThanOrEqual(r.mean.oracle + 1e-5);
    }
  });
});

import { describe, expect, it } from "vitest";
import { segmentHitsBox, segmentHitsRect, segmentsCross } from "../src/geom.ts";
import { crossing } from "../src/highways/mesh/index.ts";
import { nearestCentre } from "../src/highways/territories/index.ts";
import type { Graph } from "../src/model.ts";
import { CALL_SITE_RULES, predicateSink } from "../src/predicate-sink.ts";
import { graphInput, type LayoutInput } from "../src/bench/screen/index.ts";
import { boxIsNear, clipLength, crossIsNear, DENSE_EDGES, DUMP_SETS, dumpBoards, dumpCells, dumpCosts, DumpStopped, PredicateRecorder, readCell, screenBoard, screenEach, segmentDepth, sideIsNear, STOPPED_SECONDS, strategyKeys, summaryText, timedParts, timesText, type StrategyKey, type StrategyTime } from "./predicate-dump.ts";

// Made-up tiny boards only. The predicates of the tests take made-up points.
const P = (x: number, y: number): { x: number; y: number } => ({ x, y });

/** This function dumps one made-up board, with `run` as the work on the board, and gives its lines. */
function dumpOne(run: () => void, maxLines?: number): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const input = { id: "test/board", set: "test", family: "board", seed: 0 } as LayoutInput;
  dumpBoards(
    [input],
    () => {
      run();
      return [];
    },
    (lines) => out.push(...lines),
    maxLines === undefined ? {} : { maxLines },
  );
  return out;
}

describe("predicate dump", () => {
  it("writes an exact collinear pair as a near line with its float answer", () => {
    const lines = dumpOne(() => {
      expect(segmentsCross(P(0, 0), P(2, 0), P(1, 0), P(3, 0))).toBe(false);
    });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ case: "test/board", fn: "geom.segmentsCross", a: [0, 0], b: [2, 0], c: [1, 0], d: [3, 0], floatAnswer: false, n: 1 });
    expect(String(lines[0]!["via"])).toMatch(/predicate-dump\.test\.ts:\d+$/);
    expect(lines[0]).not.toHaveProperty("rule");
    expect(Object.keys(lines[0]!)).toEqual(["case", "fn", "a", "b", "c", "d", "floatAnswer", "via", "n"]);
    expect(lines[1]).toMatchObject({ case: "test/board", totalSegmentPairs: 1, nearSegmentPairs: 1, totalBoxTests: 0, lines: 1 });
  });

  it("gives the key of the rule to a line of mesh.crossing, a site of CALL_SITE_RULES", () => {
    const lines = dumpOne(() => {
      // A touch at an inner point: the closed test of the mesh gives a crossing.
      expect(crossing(P(0, 0), P(2, 0), P(1, 0), P(1, 3))).toBeDefined();
    });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ fn: "mesh.crossing", floatAnswer: true, rule: "mesh.crossing", n: 1 });
    expect(Object.keys(lines[0]!)).toEqual(["case", "fn", "a", "b", "c", "d", "floatAnswer", "rule", "via", "n"]);
    expect(Object.keys(CALL_SITE_RULES)).toContain(lines[0]!["rule"]);
  });

  it("gives the key of the rule to a side line of physics.outOf, and no rule to the other side lines", () => {
    const lines = dumpOne(() => {
      predicateSink!.side("physics.outOf", P(1, 1), P(0, 0), P(2, 2), CALL_SITE_RULES["physics.outOf"].zero);
      predicateSink!.side("test.side", P(1, 1), P(0, 0), P(2, 2), 0);
    });
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatchObject({ fn: "physics.outOf", floatAnswer: -1, rule: "physics.outOf" });
    expect(lines[1]).toMatchObject({ fn: "test.side", floatAnswer: 0 });
    expect(lines[1]).not.toHaveProperty("rule");
  });

  it("finds a near pair at a large scale with the relative tolerance", () => {
    const s = 1e8;
    // The point c is 1e-7 off the line of a b, far below 1e-9 * scale^2.
    expect(crossIsNear(P(s, s), P(s + 2, s + 2), P(s + 1, s + 1 + 1e-7), P(s, s + 3))).toBe(true);
    // The same shape at the scale 1 is far.
    expect(crossIsNear(P(0, 0), P(2, 2), P(1, 1.5), P(0, 3))).toBe(false);
    const lines = dumpOne(() => segmentsCross(P(s, s), P(s + 2, s + 2), P(s + 1, s + 1 + 1e-7), P(s, s + 3)));
    expect(lines[0]).toMatchObject({ fn: "geom.segmentsCross", a: [s, s], c: [s + 1, s + 1 + 1e-7] });
    expect(lines[1]).toMatchObject({ totalSegmentPairs: 1, nearSegmentPairs: 1 });
  });

  it("writes a box test at the distance 5e-7 of a side, and keeps the exact floats of the box", () => {
    const box = { x: 0.1, y: 0.2, w: 10, h: 10 };
    expect(segmentDepth(P(0.1, 0.2 - 5e-7), P(10, 0.2 - 5e-7), 0.1, 0.2, 10.1, 10.2)).toBeCloseTo(-5e-7, 12);
    const lines = dumpOne(() => {
      expect(segmentHitsBox(P(0.1, 0.2 - 5e-7), P(10, 0.2 - 5e-7), box)).toBe(false);
      // A segment through the middle of the box is far.
      expect(segmentHitsBox(P(-5, 5), P(15, 5), box)).toBe(true);
    });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ fn: "geom.segmentHitsBox", a: [0.1, 0.2 - 5e-7], b: [10, 0.2 - 5e-7], box, eps: 1e-6, floatAnswer: false });
    expect(lines[1]).toMatchObject({ totalBoxTests: 2, nearBoxTests: 1, totalSegmentPairs: 0 });
    expect(JSON.parse(JSON.stringify(lines[0]))).toEqual(lines[0]);
  });

  it("gives the 4 sides of segmentHitsRect, and counts one test for one call", () => {
    const lines = dumpOne(() => segmentHitsRect(P(0, 0), P(0, 5), 0, 0, 10, 10));
    expect(lines[0]).toMatchObject({ fn: "geom.segmentHitsRect", rect: [0, 0, 10, 10], floatAnswer: false });
    expect(lines[1]).toMatchObject({ totalBoxTests: 1, tests: { "geom.segmentHitsRect": 1 } });
  });

  it("finds a short segment deep in the box with a clipped length near eps", () => {
    expect(clipLength(P(5, 5), P(5 + 1e-6, 5), 0, 0, 10, 10)).toBeCloseTo(1e-6, 12);
    expect(boxIsNear(P(5, 5), P(5 + 1e-6, 5), 0, 0, 10, 10, 1e-6)).toBe(true);
    expect(boxIsNear(P(5, 5), P(6, 5), 0, 0, 10, 10, 1e-6)).toBe(false);
  });

  it("counts a far pair and writes only the total line", () => {
    const lines = dumpOne(() => {
      expect(segmentsCross(P(0, 0), P(10, 10), P(0, 10), P(10, 0))).toBe(true);
    });
    expect(lines).toEqual([
      {
        case: "test/board",
        totalSegmentPairs: 1,
        totalBoxTests: 0,
        totalNearestTests: 0,
        totalPointSideTests: 0,
        nearSegmentPairs: 0,
        nearSharedEnd: 0,
        nearBoxTests: 0,
        nearNearestTests: 0,
        nearPointSideTests: 0,
        lines: 0,
        tests: { "geom.segmentsCross": 1 },
        near: {},
      },
    ]);
  });

  it("marks a near pair with a common end", () => {
    const lines = dumpOne(() => segmentsCross(P(0, 0), P(4, 1), P(4, 1), P(9, 7)));
    expect(lines[0]).toMatchObject({ fn: "geom.segmentsCross", sharedEnd: true, floatAnswer: false });
    expect(lines[1]).toMatchObject({ nearSegmentPairs: 1, nearSharedEnd: 1 });
  });

  it("keeps one line for the repeats of a board, with their count n", () => {
    const lines = dumpOne(() => {
      for (let i = 0; i < 3; i++) segmentsCross(P(0, 0), P(2, 0), P(1, 0), P(3, 0));
    });
    expect(lines[0]).toMatchObject({ n: 3 });
    expect(lines[1]).toMatchObject({ totalSegmentPairs: 3, nearSegmentPairs: 3, lines: 1 });
  });

  it("stops the new lines at the limit, keeps the counts and marks the total line", () => {
    const lines = dumpOne(() => {
      for (let i = 0; i < 5; i++) segmentsCross(P(0, i), P(2, i), P(1, i), P(3, i));
    }, 2);
    expect(lines).toHaveLength(3);
    expect(lines[2]).toMatchObject({ totalSegmentPairs: 5, nearSegmentPairs: 5, lines: 2, truncated: true });
  });

  it("writes a near tie of the nearest centre as its own fn", () => {
    const lines = dumpOne(() => {
      expect(nearestCentre([P(0, 0), P(2, 0), P(9, 9)], P(1, 5))).toBe(0);
      expect(nearestCentre([P(0, 0), P(9, 9)], P(1, 1))).toBe(0);
    });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ fn: "territories.nearestCentre", p: [1, 5], c1: [0, 0], c2: [2, 0], i1: 0, i2: 1, floatAnswer: 0 });
    expect(lines[1]).toMatchObject({ totalNearestTests: 2, nearNearestTests: 1 });
  });

  it("writes a point exactly on a line as a near side line", () => {
    const lines = dumpOne(() => predicateSink!.side("test.side", P(1, 1), P(0, 0), P(2, 2), true));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ case: "test/board", fn: "test.side", p: [1, 1], a: [0, 0], b: [2, 2], floatAnswer: true, n: 1 });
    expect(String(lines[0]!["via"])).toMatch(/predicate-dump\.test\.ts:\d+$/);
    expect(lines[1]).toMatchObject({ totalPointSideTests: 1, nearPointSideTests: 1, totalSegmentPairs: 0, lines: 1, tests: { "test.side": 1 } });
  });

  it("finds a point near a line at a large scale, with a sign as the answer", () => {
    const s = 1e8;
    // The point p is 1e-7 off the line of a b, far below 1e-9 * scale^2.
    expect(sideIsNear(P(s + 1, s + 1 + 1e-7), P(s, s), P(s + 2, s + 2))).toBe(true);
    expect(sideIsNear(P(1, 1.5), P(0, 0), P(2, 2))).toBe(false);
    const lines = dumpOne(() => {
      for (let i = 0; i < 2; i++) predicateSink!.side("test.side", P(s + 1, s + 1 + 1e-7), P(s, s), P(s + 2, s + 2), -1);
    });
    expect(lines[0]).toMatchObject({ fn: "test.side", p: [s + 1, s + 1 + 1e-7], floatAnswer: -1, n: 2 });
    expect(lines[1]).toMatchObject({ totalPointSideTests: 2, nearPointSideTests: 2, lines: 1 });
  });

  it("counts a far point and writes only the total line", () => {
    const lines = dumpOne(() => predicateSink!.side("test.side", P(1, 5), P(0, 0), P(10, 0), 1));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ totalPointSideTests: 1, nearPointSideTests: 0, lines: 0, tests: { "test.side": 1 }, near: {} });
  });

  it("starts no more boards after stop gives true", () => {
    const boards = ["test/one", "test/two", "test/three"].map((id) => ({ id, set: "test", family: "board", seed: 0 }) as LayoutInput);
    const out: Record<string, unknown>[] = [];
    let asked = 0;
    const done = dumpBoards(boards, () => [], (lines) => out.push(...lines), { stop: () => asked++ >= 1 });
    expect(done).toBe(1);
    expect(out.map((l) => l["case"])).toEqual(["test/one"]);
  });

  it("stops in the work of a board, and keeps the lines of the board up to the stop", () => {
    // The set dense-board has 1 board. A stop only between the boards let its job run to the limit of 4 h (run 46730410439).
    const boards = ["test/long", "test/next"].map((id) => ({ id, set: "test", family: "board", seed: 0 }) as LayoutInput);
    const out: Record<string, unknown>[] = [];
    let tests = 0;
    const done = dumpBoards(
      boards,
      () => {
        for (let i = 0; i < 50; i++) {
          segmentsCross(P(0, 0), P(2, 0), P(1, 0), P(3, 0));
          tests++;
        }
        return [];
      },
      (lines) => out.push(...lines),
      { stop: () => tests >= 10, stopEvery: 5 },
    );
    // The sink asks stop after each 5 tests, so the board ends soon after the test 10, not after the test 50.
    expect(done).toBe(0);
    expect(tests).toBeGreaterThanOrEqual(10);
    expect(tests).toBeLessThan(50);
    const total = out[out.length - 1]!;
    expect(total).toMatchObject({ case: "test/long", stopped: true });
    // The stop throws in the sink, so the board recorded the test that the loop did not count.
    expect(Number(total["totalSegmentPairs"])).toBe(tests + 1);
    expect(out.some((l) => l["case"] === "test/next")).toBe(false);
    expect(predicateSink).toBe(null);
  });

  it("gives the lines of a board in work when a part is due, and before each strategy, as a named stop (DENSE-DUMP)", () => {
    // The dumps of 12-01 held the lines of the one dense board in memory to its end, so a cut job left an empty file (run 46574703251).
    const input = { id: "test/long", set: "test", family: "board", seed: 0 } as LayoutInput;
    const parts: (readonly Record<string, unknown>[])[] = [];
    const out: Record<string, unknown>[] = [];
    let tests = 0;
    const done = dumpBoards(
      [input],
      (_, begin) => {
        for (const strategy of ["router/one", "router/two"] as const) {
          begin(strategy);
          for (let i = 0; i < 6; i++) {
            segmentsCross(P(i, 0), P(i + 2, 0), P(i + 1, 0), P(i + 3, 0));
            tests++;
          }
        }
        return [];
      },
      (lines) => out.push(...lines),
      { stopEvery: 2, parts: { due: () => tests === 3, write: (lines) => parts.push(structuredClone(lines)) } },
    );
    const totals = parts.map((p) => p[p.length - 1]!);
    // One part is due after the test 4, and the other two come before a strategy.
    expect(totals.map((t) => [t["stoppedAt"], t["stopped"], t["totalSegmentPairs"]])).toEqual([["router/one", true, 0], ["router/one", true, 4], ["router/two", true, 6]]);
    // Each part has its near lines too, and not only the counts.
    expect(parts.map((p) => p.length - 1)).toEqual([0, 4, 6]);
    expect(done).toBe(1);
    expect(out[out.length - 1]).toMatchObject({ totalSegmentPairs: 12 });
    expect(out[out.length - 1]!["stopped"]).toBeUndefined();
    expect(out[out.length - 1]!["stoppedAt"]).toBeUndefined();
  });

  it("starts the time of the next part again at each write", () => {
    let now = 0;
    let written = 0;
    const parts = timedParts(100, () => written++, () => now);
    now = 99;
    expect(parts.due()).toBe(false);
    parts.write([]);
    now = 198;
    expect(parts.due()).toBe(false);
    now = 199;
    expect(parts.due()).toBe(true);
    expect(written).toBe(1);
  });

  it("fails the dump when the disk does not take a part, and gives no error of a router for it", () => {
    const input = graphInput({ nodes: ["a", "b"].map((id, i) => ({ id, box: { x: i * 200, y: 0, w: 40, h: 20 } })), edges: [{ id: "ab", source: { node: "a" }, target: { node: "b" } }] }, { id: "test/disk", set: "test", family: "disk", seed: 0, generator: null });
    const out: Record<string, unknown>[] = [];
    const full = (): never => {
      throw new Error("ENOSPC, made up");
    };
    expect(() => dumpBoards([input], (i) => screenBoard(i, ["router"]), (lines) => out.push(...lines), { stopEvery: 1, parts: { due: () => true, write: full } })).toThrow("The dump cannot write a part of the board test/disk: ENOSPC, made up");
    expect(out).toEqual([]);
    expect(predicateSink).toBe(null);
  });

  it("does not count a stopped board as a full board in the summary, and names its strategy", () => {
    const total = { ...dumpOne(() => segmentsCross(P(0, 0), P(2, 0), P(1, 0), P(3, 0)))[1]!, stopped: true, stoppedAt: "highway/meet" };
    expect(summaryText("test", [total], 1, 60)).toContain("0 of 1 boards in 60 s. The counts also have the part of test/board in highway/meet, up to its stop.");
  });

  it("has the dense board with fewer edges on the same boxes, for the law over the edges", () => {
    const board = (id: string): LayoutInput => DUMP_SETS[id]!.inputs()[0]!;
    const full = board("dense-board");
    const ids = new Set(full.edges.map((e) => e.id));
    for (const edges of DENSE_EDGES) {
      const small = board(`dense-board-${edges}`);
      expect(small.boxes).toEqual(full.boxes);
      expect(small.edges).toHaveLength(edges);
      expect(small.edges.every((e) => ids.has(e.id))).toBe(true);
    }
  });

  it("does not take the stop of a board as an error of a step", () => {
    const input = { id: "test/board", set: "test", family: "board", seed: 0 } as LayoutInput;
    const out: Record<string, unknown>[] = [];
    dumpBoards([input], () => { throw new DumpStopped(input.id); }, (lines) => out.push(...lines));
    expect(out[0]).toMatchObject({ stopped: true });
    expect(out[0]!["errors"]).toBeUndefined();
  });

  it("sums the total lines in the Markdown summary", () => {
    const totals = [dumpOne(() => segmentsCross(P(0, 0), P(2, 0), P(1, 0), P(3, 0)))[1]!, { ...dumpOne(() => segmentsCross(P(0, 0), P(10, 10), P(0, 10), P(10, 0)))[0]!, truncated: true }];
    const text = summaryText("test", totals, 3, 1);
    expect(text).toContain("2 of 3 boards");
    expect(text).toContain("| segment pairs | 2 | 1 | 0 |");
    expect(text).toContain("| geom.segmentsCross | 2 | 1 |");
    expect(text).toContain("| point-side tests | 0 | 0 | |");
    expect(text).toContain("Boards with truncated lines: test/board.");
  });

  it("sets the sink only during the work of a board", () => {
    const seen: boolean[] = [];
    dumpOne(() => seen.push(predicateSink instanceof PredicateRecorder));
    expect(seen).toEqual([true]);
    expect(predicateSink).toBe(null);
    // Without the sink, the predicates give the same answers.
    expect(segmentsCross(P(0, 0), P(10, 10), P(0, 10), P(10, 0))).toBe(true);
    expect(segmentHitsBox(P(-5, 5), P(15, 5), { x: 0, y: 0, w: 10, h: 10 })).toBe(true);
  });

  it("counts the tests of the screen of the routers, with the opt-in routers, on a made-up board of 4 boxes", () => {
    const graph: Graph = {
      nodes: [
        { id: "a", box: { x: 0, y: 0, w: 40, h: 20 } },
        { id: "b", box: { x: 200, y: 0, w: 40, h: 20 } },
        { id: "c", box: { x: 0, y: 200, w: 40, h: 20 } },
        { id: "d", box: { x: 200, y: 200, w: 40, h: 20 } },
      ],
      // The two diagonals cross, so the routers test the crossings of their routes.
      edges: [
        { id: "ad", source: { node: "a" }, target: { node: "d" } },
        { id: "bc", source: { node: "b" }, target: { node: "c" } },
        { id: "ab", source: { node: "a" }, target: { node: "b" } },
      ],
    };
    const input = graphInput(graph, { id: "test/three", set: "test", family: "three", seed: 0, generator: null });
    const out: Record<string, unknown>[] = [];
    dumpBoards([input], (i) => screenBoard(i, ["router"], true), (lines) => out.push(...lines));
    const total = out[out.length - 1]!;
    expect(total).toMatchObject({ case: "test/three" });
    expect(total["errors"]).toBeUndefined();
    expect(Number(total["totalSegmentPairs"])).toBeGreaterThan(0);
    expect(Number(total["totalBoxTests"])).toBeGreaterThan(0);
    // The opt-in router `annealing` has its own copy of the crossing test.
    expect(Object.keys(total["tests"] as object)).toContain("annealing.properCross");
    expect(predicateSink).toBe(null);
  }, 60_000);

  it("counts the side tests of the step levels on the made-up board of 4 boxes", () => {
    const graph: Graph = {
      nodes: [
        { id: "a", box: { x: 0, y: 0, w: 40, h: 20 } },
        { id: "b", box: { x: 200, y: 0, w: 40, h: 20 } },
        { id: "c", box: { x: 0, y: 200, w: 40, h: 20 } },
        { id: "d", box: { x: 200, y: 200, w: 40, h: 20 } },
      ],
      edges: [
        { id: "ad", source: { node: "a" }, target: { node: "d" } },
        { id: "bc", source: { node: "b" }, target: { node: "c" } },
        { id: "ab", source: { node: "a" }, target: { node: "b" } },
      ],
    };
    const input = graphInput(graph, { id: "test/levels", set: "test", family: "levels", seed: 0, generator: null });
    const out: Record<string, unknown>[] = [];
    dumpBoards([input], (i) => screenBoard(i, ["levels"]), (lines) => out.push(...lines));
    const total = out[out.length - 1]!;
    expect(total["errors"]).toBeUndefined();
    expect(Number(total["totalPointSideTests"])).toBeGreaterThan(0);
    // The measure of the symmetry finds the corners of each route with a side test.
    expect(Object.keys(total["tests"] as object)).toContain("symmetry.cornersOf");
  }, 60_000);
});

describe("the cells of a dump", () => {
  /** A made-up board of 4 boxes with two edges that cross. */
  const input = graphInput(
    {
      nodes: ["a", "b", "c", "d"].map((id, i) => ({ id, box: { x: (i % 2) * 200, y: Math.floor(i / 2) * 200, w: 40, h: 20 } })),
      edges: [
        { id: "ad", source: { node: "a" }, target: { node: "d" } },
        { id: "bc", source: { node: "b" }, target: { node: "c" } },
      ],
    },
    { id: "test/cells", set: "test", family: "cells", seed: 0, generator: null },
  );
  it("hold each strategy of the dense board one time, and balance the recorded times", () => {
    const set = DUMP_SETS["dense-board"]!;
    const keys = strategyKeys(set.steps, set.optIn);
    const costs = dumpCosts("dense-board");
    const cells = dumpCells(keys, costs, 8);
    expect(cells).toHaveLength(8);
    expect(cells.flat().sort()).toEqual([...keys].sort());
    const time = (key: StrategyKey): number => {
      const c = costs.find((x) => x.strategy === key);
      return c === undefined || c.stopped ? STOPPED_SECONDS : c.seconds;
    };
    const sums = cells.map((cell) => cell.reduce((s, key) => s + time(key), 0));
    // The longest job is one stopped strategy, so two cells differ by its time at most. Each cell ends in the 320 min that its job gives to the script.
    expect(Math.max(...sums) - Math.min(...sums)).toBeLessThanOrEqual(STOPPED_SECONDS);
    expect(Math.max(...sums)).toBeLessThan(320 * 60);
    // The record names only strategies of the set.
    expect(costs.filter((c) => !keys.includes(c.strategy))).toEqual([]);
  });

  it("put a strategy with no recorded time in a cell, and give more cells than strategies as empty cells", () => {
    const cells = dumpCells(["router/new", "router/corners"], [{ strategy: "router/corners", seconds: 1, stopped: false }], 3);
    expect(cells).toEqual([["router/new"], ["router/corners"], []]);
    expect(() => dumpCells([], [], 0)).toThrow(RangeError);
  });

  it("read the text of a cell, and refuse a cell outside the count", () => {
    expect(readCell("2/8")).toEqual({ index: 1, count: 8 });
    for (const text of ["0/8", "9/8", "2", "a/b", ""]) expect(() => readCell(text), text).toThrow(RangeError);
  });

  it("give the near lines of the full dump together", () => {
    const steps = ["router", "highway"] as const;
    const linesOf = (run: () => readonly string[]): string[] => {
      const out: Record<string, unknown>[] = [];
      dumpBoards([input], run, (lines) => out.push(...lines));
      expect(out[out.length - 1]!["errors"]).toBeUndefined();
      // The count `n` and the first caller `via` depend on the order of the runs. The other fields are the near input.
      return out.slice(0, -1).map(({ n: _n, via: _via, ...near }) => JSON.stringify(near));
    };
    const full = linesOf(() => screenBoard(input, steps));
    const parts = dumpCells(strategyKeys(steps), [], 3).flatMap((cell) => linesOf(() => screenEach(input, steps, false, cell, () => {})));
    expect(full.length).toBeGreaterThan(20);
    expect([...new Set(parts)].sort()).toEqual([...new Set(full)].sort());
  }, 60_000);

  it("give the time of each strategy, and mark the strategy that the deadline stopped", () => {
    const times: StrategyTime[] = [];
    let asked = 0;
    const out: Record<string, unknown>[] = [];
    dumpBoards([input], (i) => screenEach(i, ["router"], false, ["router/straight", "router/corners", "router/shared"], (t) => times.push(t)), (lines) => out.push(...lines), {
      stop: () => asked++ > 0 && times.length >= 1,
      stopEvery: 1,
    });
    expect(times.map((t) => [t.strategy, t.stopped])).toEqual([["router/straight", false], ["router/corners", true]]);
    expect(out[out.length - 1]).toMatchObject({ stopped: true });
    const text = timesText(times, 3);
    expect(text).toContain("2 of 3 strategies ran.");
    expect(text).toMatch(/\| router\/corners \| [\d.]+, stopped \|/);
  });
});

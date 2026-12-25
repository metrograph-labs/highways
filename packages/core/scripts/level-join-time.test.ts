import { describe, expect, it } from "vitest";
import { levelCrossings } from "../src/bench/measures/level-crossings.ts";
import { highwaysRegistry } from "../src/families/index.ts";
import type { Graph, Level } from "../src/model.ts";
import { sectionsRouter } from "../src/routers/index.ts";
import { SECTIONS_SCHEMA } from "../src/strategies/schemas.ts";
import { JOIN_WORK } from "../src/visibility.ts";
import { type GroupTime, groupTime, levelJoinDefault, levelJoinRuns, readJoinCost, skipBound } from "./level-join-time.ts";

const runs = levelJoinRuns();
const WALLED = ["walled", "walled-largest"];

/** This function counts the boxes that the level links of a board go through. The last level has the routes of the edges, so it does not count. */
function crossings(graph: Graph, levelJoinWork: number): number {
  const levels = (sectionsRouter({ name: "sections-tree", stretch: Infinity, levelJoinWork }).route(graph).levels ?? []) as readonly Level[];
  return levels.slice(0, -1).reduce((sum, level) => sum + levelCrossings(level, graph.nodes).crossed.reduce((n, c) => n + c.items.length, 0), 0);
}

const LOG = [
  "measure	step	2026-12-25T10:12:00.0000000Z CPU: Made CPU (R) 1.0. Median ratio on/off: 1.009. A/A band: 0.993 to 1.010.",
  "measure	step	2026-12-25T10:12:00.0000000Z Group ratios of sections-tree, on/off: 2x 1.007, walled-largest 0.969. A/A band: 0.964 to 1.012.",
  "measure	step	2026-12-25T10:12:00.0000000Z Report only, levelJoinWork on/off: 2x 1.500, walled-largest 1.500.",
  "measure	step	2026-12-25T10:12:00.0000000Z Report only, levelJoinWork on/off with the join of the routes in both arms: 2x 1.012, walled-largest 1.003. A/A band: 0.964 to 1.012.",
  "measure	step	2026-12-25T10:12:00.0000000Z | gains-1 | 150 | 1365 | 20 | 9956 | 4 | false | true | 3.3 | 3.0 | 4.2 | -0.3 |",
  "measure	step	2026-12-25T10:12:00.0000000Z | pays-1 | 150 | 1365 | 0 | 9956 | 0 | false | true | 3.3 | 3.4 | 4.2 | 0.0 |",
  "measure	step	2026-12-25T10:12:00.0000000Z | free-1 | 150 | 0 | 0 | 0 | 0 | false | true | 3.3 | 3.4 | 4.2 | 0.0 |",
].join("\n");

const time = (over: Partial<GroupTime>): GroupTime => ({ group: "walled", median: 1.02, low: 1, high: 1.03, slower: 12, faster: 0, pastBand: 0, p: 0.001, ...over });

describe("the time of the join of the levels (JOIN-SHADOW)", () => {
  it("reads the log of a run: the ratios of the join alone, and the boards that pay and gain nothing", () => {
    expect(readJoinCost("7", LOG)).toEqual({
      run: "7",
      date: "2026-12-25",
      cpu: "Made CPU (R) 1.0",
      band: [0.964, 1.012],
      levels: { "2x": 1.012, "walled-largest": 1.003 },
      tree: { "2x": 1.007, "walled-largest": 0.969 },
      paying: [["pays-1", 3.3, 3.4]],
      boards: 3,
    });
    expect(() => readJoinCost("7", LOG.replace("in both arms", ""))).toThrow("run 7 has no ratios of the levels");
    expect(() => groupTime([readJoinCost("7", LOG)], "levels", "walled")).toThrow("run 7 has no group walled");
  });

  it("has more than one run on the new setup, so a cost inside the band of one run shows", () => {
    expect(runs.length).toBeGreaterThanOrEqual(10);
    expect(new Set(runs.map((r) => r.run)).size).toBe(runs.length);
    for (const r of runs) expect(r.band[0], r.run).toBeLessThan(r.band[1]);
    const walled = groupTime(runs, "levels", "walled");
    expect(walled.slower).toBe(runs.length);
    expect(walled.pastBand).toBeLessThan(runs.length / 2);
    expect(walled.p).toBeLessThan(0.01);
    expect(walled.low).toBeGreaterThan(1);
  });

  it("turns the join on for a gain, or for no cost, and not for a cost with no gain", () => {
    expect(levelJoinDefault([time({})], 0)).toBe("off");
    expect(levelJoinDefault([time({})], 1)).toBe("on");
    expect(levelJoinDefault([time({ slower: 7, faster: 5, p: 0.77 })], 0)).toBe("on");
    expect(levelJoinDefault([time({ median: 0.98 })], 0)).toBe("on");
    expect(levelJoinDefault([time({ median: 0.98 }), time({})], 0)).toBe("off");
  });

  it("agrees with the default of `levelJoinWork`, from the time of the record and the crossings of the code", () => {
    const reg = highwaysRegistry();
    let removed = 0;
    for (let seed = 0; seed < 8; seed++) {
      const { graph } = reg.generate("walled-level", seed);
      removed += crossings(graph, 0) - crossings(graph, JOIN_WORK);
    }
    const choice = levelJoinDefault(WALLED.map((group) => groupTime(runs, "levels", group)), removed);
    expect(choice).toBe("off");
    expect(SECTIONS_SCHEMA.levelJoinWork.default === 0 ? "off" : "on").toBe(choice);
  });
});

describe("the most that a skip of the join can save (JOIN-SKIP)", () => {
  it("is less than 0.2 ms and 3 % of the route on the boards that pay and gain nothing", () => {
    const bound = skipBound(runs);
    expect(bound.paying).toBeGreaterThan(bound.boards / 2);
    expect(bound.ms).toBeLessThan(0.2);
    expect(bound.share).toBeGreaterThan(0);
    expect(bound.share).toBeLessThan(0.03);
  });
});

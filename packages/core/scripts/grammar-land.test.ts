import { describe, expect, it } from "vitest";
import { routeDrawSpace } from "../src/route-space.ts";
import { GRAMMAR_SCREEN_SCHEMA, GRAMMAR_STAGE, type GrammarScreen } from "./grammar-join.ts";
import { landedText, landGrammarScreen } from "./grammar-land.ts";
import { spaceDigest } from "./space-size-rows.ts";

const point = (index: number) => ({ index, id: `p${index}`, stage: GRAMMAR_STAGE, outputs: { "in/a": `h${index}` }, seconds: 1.5, skipped: 0, stopped: 0, hard: 0, medians: { ms: 2 } });
const screen: GrammarScreen = {
  schema: GRAMMAR_SCREEN_SCHEMA,
  space: routeDrawSpace.engine,
  digest: spaceDigest(routeDrawSpace),
  set: "screen-v1",
  n: 2,
  shards: 1,
  inputs: 1,
  records: 2,
  seconds: 3,
  longest: 3,
  secondsPerPoint: 1.5,
  cpus: ["cpu"],
  distinct: 2,
  stopped: 0,
  missing: [],
  points: [point(0), point(1)],
};

describe("the landing of the grammar screen (D23-SCREEN1)", () => {
  it("keeps the run, the counts and the medians, and no output hash", () => {
    const text = landedText(landGrammarScreen(screen, "42"));
    expect(JSON.parse(text)).toMatchObject({ schema: GRAMMAR_SCREEN_SCHEMA, run: "42", n: 2, distinct: 2, points: [{ index: 0, id: "p0", medians: { ms: 2 } }, { index: 1 }] });
    expect(text).not.toContain("outputs");
    expect(text.trim().split("\n")).toHaveLength(5);
  });

  it("keeps the cost of each point, and counts a stopped point as a result", () => {
    const landed = landGrammarScreen({ ...screen, stopped: 1, points: [point(0), { ...point(1), seconds: 180, stopped: 1 }] }, "42");
    expect(landed.stopped).toBe(1);
    expect(landed.points.map((p) => [p.seconds, p.stopped])).toEqual([[1.5, 0], [180, 1]]);
  });

  it("refuses a screen with a missing point, and names it", () => {
    expect(() => landGrammarScreen({ ...screen, records: 1, missing: [{ shard: 3, points: [1] }], points: [point(0)] }, "42")).toThrow("no result of 1 point: shard 3 (1 point): 1.");
  });

  it("refuses the file of an older join, which has no list of the missing points", () => {
    const { missing: _, ...old } = screen;
    expect(() => landGrammarScreen(old as GrammarScreen, "42")).toThrow("an older join wrote it");
  });

  it("refuses another form, a stale space, a lost point, a lost record and a run with no number", () => {
    expect(() => landGrammarScreen({ ...screen, schema: "x/1" }, "42")).toThrow("has the form x/1");
    expect(() => landGrammarScreen({ ...screen, digest: "0" }, "42")).toThrow("another space");
    expect(() => landGrammarScreen({ ...screen, points: [point(0)] }, "42")).toThrow("1 points of 2");
    expect(() => landGrammarScreen({ ...screen, records: 1 }, "42")).toThrow("1 records");
    expect(() => landGrammarScreen(screen, "")).toThrow("id of a run");
  });
});

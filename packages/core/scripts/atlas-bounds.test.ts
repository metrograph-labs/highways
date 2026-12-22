import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bundleStretch } from "../src/bench/measures/bundles.ts";
import { makeFixture } from "../src/fixtures.ts";
import { polylineLength } from "../src/geom.ts";
import { screen, SCREEN_SETS } from "../src/bench/screen/index.ts";
import { ROUTERS } from "../src/routers/index.ts";
import { ATLAS_SETS, boundRows, boundsText, boxGap, FIXED_BOUNDS, keptRecords, stretchBound, type BoundRow } from "./atlas-bounds.ts";
import { setInputs } from "./corpus-files.ts";
import { GUARDS, VERDICT_STEPS } from "./screen-verdict.ts";

const RECORD = JSON.parse(readFileSync(new URL("../../../docs/research/atlas/bounds.json", import.meta.url), "utf8")) as { readonly why: Record<string, string>; readonly rows: BoundRow[] };
/** The distance that the grain of a point can hide. */
const GRAIN = 1e-6;

describe("boxGap", () => {
  const a = { x: 0, y: 0, w: 10, h: 10 };
  it("gives the distance along one axis, over a corner, and 0 for boxes that touch or overlap", () => {
    expect(boxGap(a, { x: 15, y: 2, w: 4, h: 4 })).toBe(5);
    expect(boxGap(a, { x: 2, y: -9, w: 4, h: 4 })).toBe(5);
    expect(boxGap(a, { x: 13, y: 14, w: 4, h: 4 })).toBe(5);
    expect(boxGap({ x: 13, y: 14, w: 4, h: 4 }, a)).toBe(5);
    expect(boxGap(a, { x: 10, y: 0, w: 4, h: 4 })).toBe(0);
    expect(boxGap(a, { x: 5, y: 5, w: 40, h: 40 })).toBe(0);
  });
});

describe("the bounds hold for each routing", () => {
  const boards = [1, 2, 3].map((seed) => makeFixture({ name: "t", kind: "uniform", nodes: 24, edgesPerNode: 1.7, seed }));

  it("keeps each route of each default router at or over the distance between its boxes", () => {
    for (const graph of boards) {
      expect(graph.edges.length).toBeGreaterThan(20);
      const at = new Map(graph.nodes.map((n) => [n.id, n.box]));
      const edges = new Map(graph.edges.map((e) => [e.id, e]));
      for (const router of ROUTERS)
        for (const r of router.route(graph).routes) {
          const e = edges.get(r.edge)!;
          expect(polylineLength(r.points), `${router.name} ${r.edge}`).toBeGreaterThanOrEqual(boxGap(at.get(e.source.node)!, at.get(e.target.node)!) - GRAIN);
        }
    }
  });

  it("keeps the stretch of each default router at or over the bound of the board", () => {
    const corners = ROUTERS.find((r) => r.name === "corners")!;
    for (const graph of boards) {
      const base = corners.route(graph).routes;
      const bound = stretchBound(graph, base);
      expect(bound).toBeGreaterThan(0);
      for (const router of ROUTERS) expect(bundleStretch(router.route(graph).routes, base).q95, router.name).toBeGreaterThanOrEqual(bound - GRAIN);
    }
  });

  it("gives the stretch 1 for a board with no route to measure", () => {
    expect(stretchBound({ nodes: [], edges: [] }, [])).toBe(1);
  });

  it("holds for each built-in router on the guard measures of the screen", () => {
    const set = SCREEN_SETS["screen-v1"]!;
    const inputs = setInputs(set).filter((i) => i.family === "tiny-uniform");
    const { records } = screen("router", [], { set, inputs });
    for (const r of records)
      for (const { name } of GUARDS["router"]!) {
        const { bound } = FIXED_BOUNDS[name]!;
        const value = r.measures[name];
        if (value === undefined) continue;
        if (name === "route.plug-spacing.min" || name === "route.bundle.ink-saved") expect(value, `${r.strategy} ${name}`).toBeLessThanOrEqual(bound + GRAIN);
        else expect(value, `${r.strategy} ${name}`).toBeGreaterThanOrEqual(bound - GRAIN);
      }
  });
});

describe("the committed record", () => {
  it("has one row for each family of each guard measure of each step", () => {
    const want = ATLAS_SETS.flatMap((id) => {
      const families = [...new Set(setInputs(SCREEN_SETS[id]!).map((i) => i.family))];
      return VERDICT_STEPS.flatMap((step) => GUARDS[step]!.flatMap((g) => families.map((f) => `${id}|${step}|${g.id}|${f}`)));
    });
    expect(RECORD.rows.map((r) => `${r.set}|${r.step}|${r.guard}|${r.family}`).sort()).toEqual(want.sort());
    for (const r of RECORD.rows) expect(RECORD.why[r.measure], r.measure).toBeTruthy();
  });

  // The other families take longer. A new snapshot moves the means of this family too, so the test tells when the record is old.
  it("equals a new record of the family `tiny-uniform` of `screen-v1`", () => {
    const fresh = boundRows("screen-v1", { families: ["tiny-uniform"] });
    const stored = RECORD.rows.filter((r) => r.set === "screen-v1" && r.family === "tiny-uniform");
    expect(boundsText(fresh)).toBe(boundsText(stored));
  });

  it("reads the mean of the base from the records that it gets", () => {
    const one = keptRecords("screen-v1", "router").filter((r) => r.strategy === "shared" && r.input === "screen-v1/tiny-uniform/s0");
    expect(one).toHaveLength(1);
    const made = { ...one[0]!, measures: { ...one[0]!.measures, "route.crossings": 41 } };
    const rows = boundRows("screen-v1", { steps: ["router"], records: () => [made, { ...made, strategy: "straight" }] });
    expect(rows.find((r) => r.guard === "R1")).toMatchObject({ family: "tiny-uniform", n: 1, mean: 41, bound: 0 });
  });

  it("keeps the mean of the base on the good side of the bound", () => {
    for (const r of RECORD.rows) {
      const upper = r.measure === "route.plug-spacing.min" || r.measure === "route.bundle.ink-saved";
      expect(upper ? r.bound - r.mean : r.mean - r.bound, `${r.set} ${r.step} ${r.guard} ${r.family}`).toBeGreaterThanOrEqual(-GRAIN);
    }
  });
});

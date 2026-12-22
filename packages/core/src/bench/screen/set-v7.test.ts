import { readFileSync } from "node:fs";
import { checkSplit } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { cellCoverage, ROUTING_CELLS } from "./cell-coverage.ts";
import { applyChange, arrivalBoard, CHANGE_STEPS } from "./changes-set.ts";
import { formatInput, inputGraph, type LayoutInput } from "./forms.ts";
import { documentHash } from "./hash.ts";
import { screen } from "./screen.ts";
import { CHANGES_V1, checkFamilies, COUNTS_10K_V1, COUNTS_V1, manifestHash, ONLINE_V1, SCREEN_SETS, SCREEN_V3, SCREEN_V7, SCREEN_V7_ARMS, SCREEN_V8, screenInputs, screenSplit, setManifest, splitPath, type LayoutCorpus, type ScreenSet } from "./set.ts";

const root = new URL("../../../../../corpus/", import.meta.url);
const readJson = (path: string): unknown => JSON.parse(readFileSync(new URL(path, root), "utf8"));
const v7 = screenInputs(SCREEN_V7);
const changes = screenInputs(CHANGES_V1);

/** This function compares a set with its files, its split file and its claims. */
function expectFiles(set: ScreenSet, inputs: readonly LayoutInput[], hash: string): void {
  expect(SCREEN_SETS[set.id]).toBe(set);
  for (const input of inputs) {
    expect(input.hash).toBe(documentHash(input));
    expect(readJson(`${input.id}.json`), input.id).toEqual(input);
    expect(JSON.parse(formatInput(input))).toEqual(input);
  }
  const manifest = readJson(`${set.id}/corpus.json`) as LayoutCorpus;
  expect(manifest).toEqual(setManifest(set, inputs));
  expect(manifestHash(manifest)).toBe(hash);
  const split = screenSplit(set)!;
  expect(splitPath(split)).toBe(`splits/${set.id}.${hash}.json`);
  expect(readJson(splitPath(split))).toEqual(split);
  expect(checkSplit(split, manifest, "default")).toEqual([]);
  expect(checkFamilies(manifest, inputs)).toEqual([]);
}

describe("the screen set screen-v7", () => {
  it("has the control and the 13 arms, each with the seeds 0 to 9, and matches its files", () => {
    expect(SCREEN_V7.families.map((f) => f.name)).toEqual(["cells.plain", ...SCREEN_V7_ARMS.map(([d, v]) => `cells.${d}-${v}`)]);
    expect(v7).toHaveLength(140);
    expectFiles(SCREEN_V7, v7, "cf64d8c770d48526");
  });

  it("gives each arm the boxes of the control, and the cell of the arm changes in one dimension only", () => {
    const at = new Map(v7.map((i) => [i.id, i]));
    for (const [dimension, value] of SCREEN_V7_ARMS)
      for (let k = 0; k < 10; k++) {
        const plain = at.get(`screen-v7/cells.plain/s${k}`)!;
        const arm = at.get(`screen-v7/cells.${dimension}-${value}/s${k}`)!;
        const place = (i: LayoutInput) => i.boxes.map((b) => [b.id, b.x, b.y, b.w, b.h]);
        expect(place(arm), arm.id).toEqual(place(plain));
        expect(arm.cell, arm.id).toEqual({ ...plain.cell, [dimension]: value });
        expect(arm.obstacles !== undefined, arm.id).toBe(dimension === "obstacles");
        expect(inputGraph(arm).nodes).toHaveLength(64 + (arm.obstacles?.length ?? 0));
      }
  });
});

describe("the screen set screen-v8", () => {
  const v8 = screenInputs(SCREEN_V8);

  it("has the control, the 5 other values of the sizes and walled-level, and matches its files", () => {
    expect(SCREEN_V8.families.map((f) => f.name)).toEqual(["cells.plain", ...["identical", "nearIdentical", "heavyTail", "bimodal", "extremeAspect"].map((v) => `cells.sizes-${v}`), "walled-level"]);
    expect(v8).toHaveLength(70);
    expectFiles(SCREEN_V8, v8, "6535e3c308e7ffb7");
  });

  it("has the control of screen-v7, and each arm of the sizes changes one dimension of the cell and no edge", () => {
    const at = new Map([...v7, ...v8].map((i) => [i.id, i]));
    for (const arm of v8.filter((i) => i.family.startsWith("cells."))) {
      const plain = at.get(`screen-v7/cells.plain/s${arm.seed}`)!;
      expect(arm.edges, arm.id).toEqual(plain.edges);
      if (arm.family === "cells.plain") expect(arm.boxes, arm.id).toEqual(plain.boxes);
      else expect(arm.boxes, arm.id).not.toEqual(plain.boxes);
      expect(arm.cell, arm.id).toEqual({ ...plain.cell, sizes: arm.family.replace(/^cells\.(sizes-|plain)/, "") || "uniform" });
    }
  });
});

describe("the sets of the counts", () => {
  it("has boards of 1, 10 and 1000 boxes, and matches its files", () => {
    const inputs = screenInputs(COUNTS_V1);
    expect(inputs.map((i) => i.boxes.length)).toEqual([1, 10, 1000].flatMap((n) => Array<number>(10).fill(n)));
    expectFiles(COUNTS_V1, inputs, "107a07086c28aa6f");
  });

  it("has 3 boards of 10,000 boxes with no files, so the hash of the manifest pins them", () => {
    const inputs = screenInputs(COUNTS_10K_V1);
    expect(inputs.map((i) => [i.boxes.length, i.edges.length])).toEqual(Array(3).fill([10_000, 15_000]));
    const manifest = setManifest(COUNTS_10K_V1, inputs);
    expect(manifestHash(manifest)).toBe("d3d410b053a065b7");
    expect(checkFamilies(manifest, inputs)).toEqual([]);
    expect(screenSplit(COUNTS_10K_V1, manifest)).toBeUndefined();
  });

  it("gives a deterministic record with no hard break for each router on a board of 1 box with no edge", () => {
    const [input] = screenInputs({ ...COUNTS_V1, families: [{ ...COUNTS_V1.families[0]!, seeds: 1 }] });
    const { records } = screen("router", [], { inputs: [input!] });
    expect(records.length).toBeGreaterThanOrEqual(9);
    for (const r of records) expect([r.skipped, r.deterministic, Object.values(r.hard).every((n) => n === 0)], r.strategy).toEqual([undefined, true, true]);
  });
});

describe("the online sequences of online-v1", () => {
  const online = screenInputs(ONLINE_V1);

  it("has 20 sequences of 5 boards, and matches its files", () => {
    expect(online).toHaveLength(100);
    expectFiles(ONLINE_V1, online, "4dcd616ae25ab0bc");
  });

  it("starts each board with the board before it, and the last step has each box and each edge", () => {
    const at = new Map(online.map((i) => [i.id, i]));
    const sorted = <T extends { readonly id: string }>(list: readonly T[]): T[] => [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const input of online) {
      expect(input.cell?.mode, input.id).toBe("online");
      const ids = new Set(input.boxes.map((b) => b.id));
      for (const e of input.edges) expect([ids.has(e.source), ids.has(e.target)], `${input.id} ${e.id}`).toEqual([true, true]);
      if (input.step === undefined) expect([input.base, input.change, input.family.endsWith(".arrive-0")]).toEqual([undefined, undefined, true]);
      else {
        const base = at.get(input.base!)!;
        expect([input.change, input.seed, base.step ?? 0]).toEqual(["add", base.seed, input.step - 1]);
        expect(input.boxes.length).toBeGreaterThan(base.boxes.length);
        expect(input.boxes.slice(0, base.boxes.length), input.id).toEqual(base.boxes);
        expect(input.edges.slice(0, base.edges.length), input.id).toEqual(base.edges);
      }
      if (input.family === "cells.plain.arrive-4") {
        const full = v7.find((i) => i.family === "cells.plain" && i.seed === input.seed)!;
        expect(sorted(input.boxes), input.id).toEqual(sorted(full.boxes));
        expect(sorted(input.edges), input.id).toEqual(sorted(full.edges));
      }
    }
    expect(() => arrivalBoard({ nodes: [], edges: [] }, 5, 1)).toThrow(RangeError);
    expect(arrivalBoard({ nodes: [], edges: [] }, 0, 1)).toEqual({ nodes: [], edges: [] });
  });

  it("gives the stability of a router at each arrival, and straight lines do not move", () => {
    const inputs = online.filter((i) => i.seed === 0 && i.family.startsWith("cells.plain"));
    const { records } = screen("router", [], { inputs, baselines: ["straight"] });
    const moves = records.map((r) => Object.entries(r.measures ?? {}).filter(([k]) => k.startsWith("route.stability.base.")).length);
    expect(moves[0]).toBe(0);
    for (const n of moves.slice(1)) expect(n).toBeGreaterThan(0);
  });
});

describe("the change sequences of changes-v1", () => {
  it("has 30 sequences of 5 boards, and matches its files", () => {
    expect(CHANGES_V1.families).toHaveLength(15);
    expect(changes).toHaveLength(150);
    expectFiles(CHANGES_V1, changes, "0c9b2ccd701b54f0");
  });

  it("starts each sequence at the board of its family, and each step is one change of the step before it", () => {
    const at = new Map(changes.map((i) => [i.id, i]));
    const v3 = screenInputs({ ...SCREEN_V3, families: SCREEN_V3.families.filter((f) => ["tiny-uniform", "small-clustered"].includes(f.name)) });
    for (const start of changes.filter((i) => i.step === undefined)) {
      const name = start.family.replace(".step-0-base", "");
      const board = name === "cells.plain" ? v7.find((i) => i.family === name && i.seed === start.seed)! : v3.find((i) => i.family === name && i.seed === start.seed)!;
      expect(start.boxes, start.id).toEqual(board.boxes);
      expect([start.base, start.change, start.cell?.mode]).toEqual([undefined, undefined, "offline"]);
    }
    const sorted = <T extends { readonly id: string }>(list: readonly T[]): T[] => [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const input of changes.filter((i) => i.step !== undefined)) {
      const base = at.get(input.base!)!;
      expect([input.change, input.seed, base.step ?? 0, input.cell?.mode], input.id).toEqual([CHANGE_STEPS[input.step! - 1], base.seed, input.step! - 1, "incremental"]);
      const old = new Map(base.boxes.map((b) => [b.id, b]));
      const own = new Map(input.boxes.map((b) => [b.id, b]));
      const grown = input.boxes.filter((b) => old.has(b.id) && (old.get(b.id)!.w !== b.w || old.get(b.id)!.h !== b.h));
      const came = input.boxes.filter((b) => !old.has(b.id));
      const gone = base.boxes.filter((b) => !own.has(b.id));
      const counts = { resize: [1, 0, 0], add: [0, 1, 0], remove: [0, 0, 1], reorder: [0, 0, 0] }[input.change as "add"];
      expect([grown.length, came.length, gone.length], input.id).toEqual(counts);
      if (input.change === "reorder") {
        expect(input.boxes, input.id).not.toEqual(base.boxes);
        expect(sorted(input.boxes), input.id).toEqual(sorted(base.boxes));
        expect(sorted(input.edges), input.id).toEqual(sorted(base.edges));
      }
      const left = new Set(own.keys());
      for (const e of input.edges) expect(left.has(e.source) && left.has(e.target), `${input.id} ${e.id}`).toBe(true);
    }
  });

  it("gives the screen a stability against the step before for each change, and none for the start", () => {
    const one = changes.filter((i) => i.family.startsWith("tiny-uniform.") && i.seed < 2);
    const corners = screen("router", ["corners"], { inputs: one, baseline: false }).records;
    expect(corners).toHaveLength(10);
    for (const r of corners) expect(r.measures["route.stability.base.mean"] !== undefined, r.input).toBe(!r.input.includes(".step-0-"));
  });

  it("leaves a graph alone when no change is possible", () => {
    const none = { nodes: [], edges: [] };
    for (const change of CHANGE_STEPS) expect(applyChange(none, change, 1)).toEqual(none);
    const two = { nodes: [0, 1].map((i) => ({ id: `n${i}`, box: { x: 100 * i, y: 0, w: 20, h: 20 }, ports: [{ id: "p", at: { x: 100 * i, y: 5 } }] })), edges: [] };
    // A node with a fixed place of a plug does not grow, and two nodes stay.
    expect(applyChange(two, "resize", 1)).toEqual(two);
    expect(applyChange(two, "remove", 1)).toEqual(two);
  });
});

describe("the coverage of the routing cells", () => {
  const empty = (sets?: readonly ScreenSet[]): string[] => cellCoverage(sets).filter((c) => c.inputs === 0).map((c) => `${c.dimension}: ${c.value}`);

  it("shows the gaps that the sets of the cells close, and no gap stays", () => {
    const later = [SCREEN_V8, ONLINE_V1, COUNTS_V1, COUNTS_10K_V1];
    const old = Object.values(SCREEN_SETS).filter((s) => !later.includes(s));
    const before = empty(old.filter((s) => s !== SCREEN_V7 && s !== CHANGES_V1));
    const now = empty(old);
    expect(before.filter((g) => !now.includes(g))).toEqual([
      "groups: flat",
      "ports: sides",
      ...["center", "scattered", "wall", "corridors", "touching", "edge"].map((v) => `obstacles: ${v}`),
      ...["polygon", "circle", "mixed"].map((v) => `itemShape: ${v}`),
      "sizes: uniform",
      "mode: incremental",
    ]);
    expect(now).toEqual(["count: 1", "count: 1k", "count: 10k", "sizes: identical", "sizes: heavyTail", "sizes: nearIdentical", "mode: online"]);
    expect(empty()).toEqual([]);
  });

  it("counts each input one time for each dimension, and knows each declared value", () => {
    const all = Object.values(SCREEN_SETS);
    for (const [dimension, values] of Object.entries(ROUTING_CELLS)) {
      const declared = all.flatMap((s) => s.families.map((f) => [f.cell[dimension as "groups"], f.seeds] as const)).filter(([v]) => v !== undefined || dimension === "itemShape");
      const counted = cellCoverage(all).filter((c) => c.dimension === dimension).reduce((n, c) => n + c.inputs, 0);
      expect(counted, dimension).toBe(declared.reduce((n, [, seeds]) => n + seeds, 0));
      for (const [v] of declared) if (v !== undefined) expect(values, dimension).toContain(v);
    }
  });

  it("is the table of docs/LAYOUT-RECORDS.md", () => {
    const text = readFileSync(new URL("../../../../../docs/LAYOUT-RECORDS.md", import.meta.url), "utf8");
    for (const dimension of Object.keys(ROUTING_CELLS)) {
      const row = cellCoverage().filter((c) => c.dimension === dimension).map((c) => `\`${c.value}\` ${c.inputs}`).join(", ");
      expect(text).toContain(`| \`${dimension}\` | ${row} |`);
    }
  });
});

import { readFileSync } from "node:fs";
import { checkSplit } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { cellCoverage, ROUTING_CELLS } from "./cell-coverage.ts";
import { applyChange, CHANGE_STEPS } from "./changes-set.ts";
import { formatInput, inputGraph, type LayoutInput } from "./forms.ts";
import { documentHash } from "./hash.ts";
import { screen } from "./screen.ts";
import { CHANGES_V1, checkFamilies, manifestHash, SCREEN_SETS, SCREEN_V3, SCREEN_V7, SCREEN_V7_ARMS, screenInputs, screenSplit, setManifest, splitPath, type LayoutCorpus, type ScreenSet } from "./set.ts";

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

  it("shows the gaps that screen-v7 and changes-v1 close, and the gaps that stay", () => {
    const before = empty(Object.values(SCREEN_SETS).filter((s) => s !== SCREEN_V7 && s !== CHANGES_V1));
    const now = empty();
    expect(before.filter((g) => !now.includes(g))).toEqual([
      "groups: flat",
      "ports: sides",
      ...["center", "scattered", "wall", "corridors", "touching", "edge"].map((v) => `obstacles: ${v}`),
      ...["polygon", "circle", "mixed"].map((v) => `itemShape: ${v}`),
      "sizes: uniform",
      "mode: incremental",
    ]);
    expect(now).toEqual(["count: 1", "count: 1k", "count: 10k", "sizes: identical", "sizes: heavyTail", "sizes: nearIdentical", "mode: online"]);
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

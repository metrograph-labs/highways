import { readFileSync } from "node:fs";
import { checkSplit } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { checkFamilies, inputGraph, manifestHash, mulberry32, SCREEN_SETS, screenInputs, screenSplit, splitPath, stepSeed, type LayoutCorpus, type LayoutInput } from "../src/bench/screen/index.ts";
import { wholeStrategies } from "../src/strategies/builtins.ts";
import { corpusInputs, screenSet } from "./corpus-files.ts";
import { PACKED_GAP, PACKED_STRESS, PACKED_TIGHT_GAP, PACKED_V1 } from "./packed-set.ts";

const root = new URL("../../../corpus/", import.meta.url);
const readJson = (path: string): unknown => JSON.parse(readFileSync(new URL(path, root), "utf8"));
const files = corpusInputs(PACKED_V1.id)!;
const made = screenInputs(PACKED_V1);

/** The 7 box generators of the item CORPUS, in its order. */
const GENERATORS = ["rect-scattered", "rect-grid", "gallery", "dashboard", "cards", "word-cloud", "edge-cases"];

/** This function gives an input without the places that the packer wrote and without the hash of the file. */
function unplaced(input: LayoutInput): unknown {
  const { hash: _hash, boxes, ...rest } = input;
  return { ...rest, boxes: boxes.map(({ x: _x, y: _y, ...box }) => box) };
}

/** This function gives the least space between two boxes: the larger one of the free widths on the two axes. A negative number is an overlap. */
function leastSpace(input: LayoutInput): number {
  let least = Infinity;
  input.boxes.forEach((a, i) => {
    for (const b of input.boxes.slice(i + 1)) least = Math.min(least, Math.max(b.x! - a.x! - a.w, a.x! - b.x! - b.w, b.y! - a.y! - a.h, a.y! - b.y! - b.h));
  });
  return least;
}

describe("the screen set packed-v1", () => {
  it("has a family for each of the 7 box generators, and the stress family", () => {
    expect(PACKED_V1.families.map((f) => f.name)).toEqual([...GENERATORS, PACKED_STRESS]);
    const names = new Set(files.map((i) => (i.generator!.params["base"] as { name: string }).name));
    expect([...names]).toEqual(GENERATORS);
    expect(files).toHaveLength(80);
    expect(files.map((i) => i.id)).toEqual(PACKED_V1.families.flatMap((f) => Array.from({ length: 10 }, (_, k) => `packed-v1/${f.name}/s${k}`)));
  });

  it("matches its files in each box, edge, obstacle and cell, apart from the places of the packer", () => {
    expect(made.map(unplaced)).toEqual(files.map(unplaced));
  });

  it("has its manifest, its claims and its split file", () => {
    const manifest = readJson("packed-v1/corpus.json") as LayoutCorpus;
    expect(manifest.claims).toEqual(PACKED_V1.claims);
    expect(checkFamilies(manifest, files)).toEqual([]);
    expect(manifest.inputs.map((i) => i.cell)).toEqual(files.map((i) => i.cell));
    const split = screenSplit(PACKED_V1, manifest)!;
    expect(splitPath(split)).toBe(`splits/packed-v1.${manifestHash(manifest)}.json`);
    expect(readJson(splitPath(split))).toEqual(split);
    expect(checkSplit(split, manifest, "default")).toEqual([]);
  });

  it("keeps the gap between each two boxes, and only the stress family has boxes that touch", () => {
    for (const input of files) {
      const gap = input.family === PACKED_STRESS ? 0 : input.family === "rect-scattered" ? PACKED_TIGHT_GAP : PACKED_GAP;
      expect(input.generator!.params["gap"], input.id).toBe(gap);
      const space = leastSpace(input);
      // The places of a file are rounded to 3 decimals.
      expect(space, input.id).toBeGreaterThanOrEqual(gap - 0.002);
      if (gap === 0) expect(space, input.id).toBeLessThanOrEqual(0.002);
    }
  });

  it("takes the edges from the step seed `<seed>:edges` of the generator record", () => {
    for (const input of files.filter((i) => i.family === "rect-grid")) {
      const n = input.boxes.length;
      const random = mulberry32(stepSeed(input.generator!.seed, "edges"));
      // The step shuffles the boxes, and it picks a collection for each box. Then the two next numbers give the ends of an edge.
      for (let i = 1; i < 2 * n; i++) random();
      const pick = (): string => input.boxes[Math.floor(random() * n)]!.id;
      let ends = [pick(), pick()];
      while (ends[0] === ends[1]) ends = [pick(), pick()];
      expect([input.edges[0]!.source, input.edges[0]!.target], input.id).toEqual(ends);
    }
    for (const input of files) expect(input.edges.length, input.id).toBeGreaterThan(0);
  });

  it("gives a graph that the default router routes", () => {
    for (const input of files.filter((i) => i.seed === 0)) {
      const graph = inputGraph(input);
      expect(wholeStrategies.pipeline.run(graph).result.routes, input.id).toHaveLength(graph.edges.length);
    }
  });
});

describe("the lookup of a screen set", () => {
  it("finds a set of the core and a packed set, and lists each id for an unknown id", async () => {
    expect(await screenSet("screen-v3")).toBe(SCREEN_SETS["screen-v3"]);
    expect(await screenSet("packed-v1")).toBe(PACKED_V1);
    await expect(screenSet("no-such-set")).rejects.toThrow(/screen-v1, .*packed-v1\.$/);
  });
});

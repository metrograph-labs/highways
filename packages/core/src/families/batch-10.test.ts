import { describe, expect, it } from "vitest";
import { checkProperties } from "../bench/properties.ts";
import type { Graph } from "../model.ts";
import { ROUTERS } from "../routers/index.ts";
import { BATCH_10 } from "./batch-10.ts";
import { highwaysRegistry } from "./index.ts";

const reg = highwaysRegistry();
const SEEDS = [0, 1, 2];
const board = (family: string, seed: number, dims: Record<string, number> = {}): Graph => reg.generate(family, seed, dims).graph;

/** This function gives the least free space between two boxes: the larger one of the spaces on the two axes. A negative value is an overlap. */
const space = (g: Graph): number => {
  let least = Number.POSITIVE_INFINITY;
  g.nodes.forEach(({ box: a }, i) => {
    for (const { box: b } of g.nodes.slice(i + 1)) least = Math.min(least, Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.y - b.y - b.h, b.y - a.y - a.h));
  });
  return least;
};

describe("the families of batch 10", () => {
  it("fills one rectangle with the boxes of `treemap`, and each cut has the width of `gap`", () => {
    for (const seed of SEEDS)
      for (const gap of [1, 8, 40]) {
        const g = board("treemap", seed, { boxes: 40, gap, skew: 20 });
        const right = Math.max(...g.nodes.map(({ box }) => box.x + box.w));
        const bottom = Math.max(...g.nodes.map(({ box }) => box.y + box.h));
        expect([right, bottom]).toEqual([7 * 120, 7 * 80]);
        expect(space(g), `${seed} ${gap}`).toBe(gap);
        expect(Math.min(...g.nodes.flatMap(({ box }) => [box.w, box.h]))).toBeGreaterThanOrEqual(16);
        // Each cut of a region with a fixed other side takes `gap` units away, so a gap of 1 leaves nearly the whole board to the boxes.
        const area = g.nodes.reduce((s, { box }) => s + box.w * box.h, 0) / (right * bottom);
        if (gap === 1) expect(area).toBeGreaterThan(0.97);
      }
  });

  it("gives each pin of `macro-pins` one net at most, and each net joins two blocks", () => {
    for (const seed of SEEDS) {
      const g = board("macro-pins", seed, { cols: 3, rows: 2, pins: 9, pitch: 10, gap: 60, nets: 80 });
      expect(g.nodes.map((n) => [n.box.w, n.box.h, n.ports!.length])).toEqual(Array(6).fill([100, 100, 36]));
      expect(space(g)).toBe(60);
      const pins = g.edges.flatMap((e) => [`${e.source.node}:${e.source.port}`, `${e.target.node}:${e.target.port}`]);
      expect(new Set(pins).size).toBe(pins.length);
      expect(g.edges.length).toBeGreaterThan(40);
      for (const e of g.edges) expect(e.source.node).not.toBe(e.target.node);
      // The pins of a net are on all four sides, so many nets start away from their other end.
      expect(new Set(g.edges.map((e) => e.source.port![0]))).toEqual(new Set(["n", "e", "s", "w"]));
    }
  });

  it("joins two nodes of `random-blocks` only when a way of free cells joins them", () => {
    for (const seed of SEEDS) {
      const [cols, rows, cell] = [12, 10, 40];
      const g = board("random-blocks", seed, { cols, rows, cell, blocked: 40, nodes: 30, edges: 160 });
      const at = new Map(g.nodes.map((n) => [n.id, Math.floor(n.box.y / cell) * cols + Math.floor(n.box.x / cell)]));
      const solid = new Set(g.nodes.filter((n) => n.id.startsWith("b")).map((n) => at.get(n.id)!));
      expect(solid.size).toBe(48);
      expect(new Set(at.values()).size).toBe(78);
      const reach = (from: number): Set<number> => {
        const seen = new Set([from]);
        for (const i of seen)
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const [x, y] = [(i % cols) + dx, Math.floor(i / cols) + dy];
            if (x >= 0 && x < cols && y >= 0 && y < rows && !solid.has(y * cols + x)) seen.add(y * cols + x);
          }
        return seen;
      };
      expect(g.edges.length).toBeGreaterThan(20);
      for (const e of g.edges) expect(reach(at.get(e.source.node)!).has(at.get(e.target.node)!), e.id).toBe(true);
    }
  });

  it("routes each family with `corners` and `shared` and breaks no hard rule", () => {
    for (const { name: family } of BATCH_10)
      for (const name of ["corners", "shared"])
        for (const seed of SEEDS) {
          const g = board(family, seed);
          expect(checkProperties(g, ROUTERS.find((r) => r.name === name)!.route(g)), `${family} ${name} ${seed}`).toEqual([]);
        }
  });
});

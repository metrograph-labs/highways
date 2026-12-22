import { itemShapeOf } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { graphInput, inputGraph } from "../bench/screen/forms.ts";
import { boxesOverlap, measureRouteFaults } from "../bench/links.ts";
import { cornersRouter } from "../routers/corners.ts";
import { CELL_COUNTS, CELL_FAMILIES, CELL_OBSTACLES, CELL_SIZES, CELLS, cellsCell, createFamilyRegistry, HIGHWAYS_FAMILIES, type HighwaysBoard } from "./index.ts";

const reg = createFamilyRegistry(CELL_FAMILIES);
const SEEDS = [0, 1, 2, 47, 1056];
const board = (seed: number, dims: Readonly<Record<string, string>> = {}): HighwaysBoard => reg.generate("cells", seed, dims);
const boxesOf = (b: HighwaysBoard) => b.graph.nodes.filter((n) => !b.obstacles?.includes(n.id));
const ends = (b: HighwaysBoard) => b.graph.edges.map((e) => [e.id, e.source.node, e.target.node]);

describe("the family cells", () => {
  it("is not in HIGHWAYS_FAMILIES, so the records of the worst cases do not change", () => {
    expect(CELL_FAMILIES).toEqual([CELLS]);
    expect(HIGHWAYS_FAMILIES.map((f) => f.name)).not.toContain("cells");
  });

  it("keeps the boxes and the ends of the edges under each value of the 4 cells that make pairs", () => {
    for (const seed of SEEDS) {
      const plain = board(seed);
      expect(plain.graph.nodes).toHaveLength(64);
      expect(plain.graph.edges).toHaveLength(96);
      for (const d of CELLS.dimensions.slice(0, 4))
        for (const v of (d as { values: readonly string[] }).values) {
          const b = board(seed, { [d.name]: v });
          expect(boxesOf(b).map((n) => n.box), `${d.name} ${v}`).toEqual(plain.graph.nodes.map((n) => n.box));
          expect(ends(b), `${d.name} ${v}`).toEqual(ends(plain));
        }
    }
  });

  it("puts no node on another node, except the obstacles that touch", () => {
    for (const seed of SEEDS)
      for (const obstacles of CELL_OBSTACLES) {
        const { graph } = board(seed, { obstacles });
        graph.nodes.forEach((a, i) => {
          for (const b of graph.nodes.slice(i + 1)) expect(boxesOverlap(a.box, b.box), `${obstacles} ${a.id} ${b.id}`).toBe(false);
        });
      }
  });

  it("gives the obstacles that the value names", () => {
    const boxes = (value: string, seed: number) => {
      const b = board(seed, { obstacles: value });
      const own = b.graph.nodes.filter((n) => b.obstacles?.includes(n.id)).map((n) => n.box);
      expect(b.graph.edges.some((e) => b.obstacles?.includes(e.source.node) || b.obstacles?.includes(e.target.node))).toBe(false);
      return { own, plain: boxesOf(b).map((n) => n.box) };
    };
    for (const seed of SEEDS) {
      expect(board(seed).obstacles).toBeUndefined();
      expect(boxes("center", seed).own).toHaveLength(1);
      expect(boxes("scattered", seed).own).toHaveLength(12);
      // A wall: two pieces in one line, with one door of 48 units, as high as the board.
      const wall = boxes("wall", seed).own;
      expect(new Set(wall.map((b) => b.x)).size).toBe(1);
      expect(wall[1]!.y - (wall[0]!.y + wall[0]!.h)).toBe(48);
      expect(wall[0]!.y).toBe(0);
      expect(wall[1]!.y + wall[1]!.h).toBe(768);
      // The corridors: 4 lines, and 32 units between the two lines of a pair.
      const lines = [...new Set(boxes("corridors", seed).own.map((b) => b.y))];
      expect(lines).toHaveLength(4);
      expect([lines[1]! - lines[0]! - 12, lines[3]! - lines[2]! - 12]).toEqual([32, 32]);
      // The touching obstacles: the right side of each one is the left side of the next one, along 32 units.
      const chain = boxes("touching", seed).own;
      for (let i = 1; i < chain.length; i++) {
        const [a, b] = [chain[i - 1]!, chain[i]!];
        expect(a.x + a.w).toBe(b.x);
        expect(Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)).toBe(32);
      }
      // The obstacles of the edge are outside of the boxes.
      const { own, plain } = boxes("edge", seed);
      const [left, right] = [Math.min(...plain.map((b) => b.x)), Math.max(...plain.map((b) => b.x + b.w))];
      const [top, low] = [Math.min(...plain.map((b) => b.y)), Math.max(...plain.map((b) => b.y + b.h))];
      expect(own).toHaveLength(12);
      for (const b of own) expect(b.x + b.w < left || b.x > right || b.y + b.h < top || b.y > low).toBe(true);
    }
  });

  it("gives the groups, the plugs and the shapes that the value names, and a group has its boxes together", () => {
    for (const seed of SEEDS) {
      const paths = (groups: string) => board(seed, { groups }).graph.nodes.map((n) => n.data?.["group"] as string | undefined);
      expect(paths("none").every((p) => p === undefined)).toBe(true);
      expect(new Set(paths("flat")).size).toBe(8);
      expect(paths("nested").every((p) => /^G[01]\/g[0-7]$/.test(p!))).toBe(true);
      const { nodes } = board(seed, { groups: "flat" }).graph;
      for (const g of new Set(paths("flat"))) {
        const own = nodes.filter((n) => n.data?.["group"] === g).map((n) => n.box);
        expect(own).toHaveLength(8);
        expect(Math.max(...own.map((b) => b.x + b.w)) - Math.min(...own.map((b) => b.x))).toBeLessThanOrEqual(4 * 96);
        expect(Math.max(...own.map((b) => b.y + b.h)) - Math.min(...own.map((b) => b.y))).toBeLessThanOrEqual(3 * 64);
      }
      const sides = board(seed, { ports: "sides" }).graph;
      expect(sides.nodes.flatMap((n) => n.ports ?? []).every((p) => p.side !== undefined && p.at === undefined && p.along === undefined)).toBe(true);
      expect(sides.edges.every((e) => e.source.port !== undefined && e.target.port !== undefined)).toBe(true);
      const fixed = board(seed, { ports: "fixed" }).graph.nodes.flatMap((n) => n.ports ?? []);
      expect(fixed.length).toBeGreaterThan(0);
      expect(fixed.every((p) => p.at !== undefined)).toBe(true);
    }
  });

  it("writes and reads each board as an input file, with the obstacles, the shapes and the cell that the board has", () => {
    for (const d of CELLS.dimensions)
      for (const v of (d as { values: readonly string[] }).values) {
        const b = board(3, { [d.name]: v });
        const cell = cellsCell({ [d.name]: v });
        const input = graphInput(b.graph, { id: "t/cells/s3", set: "t", family: "cells", seed: 3, generator: b.generator, cell }, b.obstacles);
        expect(inputGraph(input), `${d.name} ${v}`).toEqual(b.graph);
        expect((input.obstacles ?? []).length).toBe(b.obstacles?.length ?? 0);
        expect(input.boxes).toHaveLength(d.name === "count" ? { "1": 1, "10": 10, "100": 64, "1k": 1000, "10k": 10_000 }[v]! : 64);
        expect(itemShapeOf(input as Parameters<typeof itemShapeOf>[0])).toBe(cell.itemShape);
        expect(cell[d.name as "groups"]).toBe(v);
        expect(cell.edgeShape !== undefined, `${d.name} ${v}`).toBe(b.graph.edges.length > 0);
      }
  });

  it("keeps the slot of each box and the ends of the edges under each value of the sizes, and draws the sizes that the value names", () => {
    const areas = (dims: Readonly<Record<string, string>>): number[] => SEEDS.flatMap((s) => board(s, dims).graph.nodes.map((n) => n.box.w * n.box.h)).sort((a, b) => a - b);
    for (const seed of SEEDS) {
      const plain = board(seed);
      const slot = (b: HighwaysBoard) => b.graph.nodes.map((n) => [Math.floor((n.box.x % 480) / 96), Math.floor(n.box.x / 480), Math.floor((n.box.y % 288) / 64), Math.floor(n.box.y / 288)]);
      for (const sizes of CELL_SIZES) {
        const b = board(seed, { sizes });
        expect(ends(b), sizes).toEqual(ends(plain));
        expect(slot(b), sizes).toEqual(slot(plain));
      }
      expect(new Set(board(seed, { sizes: "identical" }).graph.nodes.map((n) => `${n.box.w} ${n.box.h}`)).size).toBe(1);
      const near = board(seed, { sizes: "nearIdentical" }).graph.nodes.map((n) => n.box);
      expect(new Set(near.map((b) => `${b.w} ${b.h}`)).size).toBeGreaterThan(4);
      for (const b of near) expect(Math.max(Math.abs(b.w / 56 - 1), Math.abs(b.h / 36 - 1))).toBeLessThan(0.04);
      for (const { box } of board(seed, { sizes: "extremeAspect" }).graph.nodes) expect(Math.max(box.w / box.h, box.h / box.w)).toBeGreaterThan(4);
    }
    // The heavy tail: the largest tenth of the boxes has more than a third of the area. The uniform sizes give it less than a fifth.
    const top = (a: readonly number[]): number => a.slice(-Math.floor(a.length / 10)).reduce((s, x) => s + x, 0) / a.reduce((s, x) => s + x, 0);
    expect(top(areas({ sizes: "heavyTail" }))).toBeGreaterThan(1 / 3);
    expect(top(areas({}))).toBeLessThan(1 / 5);
    // Two kinds: no box has an area between the small kind and the large kind.
    const two = areas({ sizes: "bimodal" });
    expect(two.filter((a) => a > 28 * 20 && a < 76 * 48)).toEqual([]);
    expect(two.filter((a) => a >= 76 * 48).length / two.length).toBeCloseTo(0.25, 1);
  });

  it("gives the count of boxes that the value names, with a free block and no box on another box, also with obstacles", () => {
    for (const count of CELL_COUNTS)
      for (const obstacles of count === "10k" ? ["none"] : CELL_OBSTACLES) {
        const b = board(1, { count, obstacles });
        const boxes = b.graph.nodes.map((n) => n.box).sort((p, q) => p.x - q.x);
        expect(b.graph.edges).toHaveLength(count === "1" ? 0 : 1.5 * boxesOf(b).length);
        // A sweep from left to right: two boxes can overlap only when their x ranges do.
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length && boxes[j]!.x < boxes[i]!.x + boxes[i]!.w; j++) expect(boxesOverlap(boxes[i]!, boxes[j]!), `${count} ${obstacles}`).toBe(false);
      }
  });

  it("makes the walls and the corridors longer ways for corners, and no route goes through a node", () => {
    const corners = cornersRouter({ name: "corners" });
    const length = (dims: Readonly<Record<string, string>>): number => {
      let sum = 0;
      for (const seed of SEEDS) {
        const { graph } = board(seed, dims);
        const result = corners.route(graph);
        expect(measureRouteFaults(graph, result).through).toBe(0);
        for (const r of result.routes) for (let i = 1; i < r.points.length; i++) sum += Math.hypot(r.points[i]!.x - r.points[i - 1]!.x, r.points[i]!.y - r.points[i - 1]!.y);
      }
      return sum;
    };
    const plain = length({});
    expect(length({ obstacles: "wall" })).toBeGreaterThan(1.01 * plain);
    expect(length({ obstacles: "corridors" })).toBeGreaterThan(1.05 * plain);
  });
});

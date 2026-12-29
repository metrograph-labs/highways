import { describe, expect, it } from "vitest";
import { countCrossings } from "../bench/crossings.ts";
import { checkProperties } from "../bench/properties.ts";
import type { Box } from "../geom.ts";
import type { Graph } from "../model.ts";
import { ROUTERS, straightRouter } from "../routers/index.ts";
import { BATCH_9 } from "./batch-9.ts";
import { highwaysRegistry } from "./index.ts";

const reg = highwaysRegistry();
const SEEDS = [0, 1, 2];
const board = (family: string, seed: number, dims: Record<string, number> = {}): Graph => reg.generate(family, seed, dims).graph;
const boxesOf = (g: Graph): ReadonlyMap<string, Box> => new Map(g.nodes.map((n) => [n.id, n.box]));
const pairs = (g: Graph): (readonly [string, string])[] => g.edges.map((e) => [e.source.node, e.target.node]);

describe("the families of batch 9", () => {
  it("keeps the free places of `snare` empty, and each edge inside `reach`", () => {
    for (const seed of SEEDS) {
      const dims = { cols: 7, rows: 6, holes: 30, reach: 2, edges: 80 };
      const g = board("snare", seed, dims);
      expect(g.nodes).toHaveLength(42 - Math.floor((42 * 30) / 100));
      expect(new Set(g.nodes.map((n) => `${n.box.w}x${n.box.h}`)).size).toBe(1);
      expect(g.edges.length).toBeGreaterThan(20);
      for (const [s, t] of pairs(g)) {
        const [i, j] = [Number(s.slice(1)), Number(t.slice(1))];
        expect(Math.max(Math.abs((i % 7) - (j % 7)), Math.abs(Math.floor(i / 7) - Math.floor(j / 7))), `${s} ${t}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it("changes only the size of `tile-ladder` with `tiles`: each edge stays in its tile or goes to the next one", () => {
    for (const seed of SEEDS)
      for (const tiles of [1, 3, 9]) {
        const g = board("tile-ladder", seed, { tiles });
        expect(g.nodes).toHaveLength(6 * tiles * tiles);
        const at = (id: string): number[] => id.slice(1, id.indexOf("b")).split("-").map(Number);
        const steps = pairs(g).map(([s, t]) => Math.abs(at(s)[0]! - at(t)[0]!) + Math.abs(at(s)[1]! - at(t)[1]!));
        expect(Math.max(...steps)).toBeLessThanOrEqual(1);
        expect(steps.filter((d) => d === 0)).toHaveLength(7 * tiles * tiles);
        // Two tiles next to each other have 2 draws of an edge, and the board drops a second edge with the same ends.
        const joints = 2 * tiles * (tiles - 1);
        const across = steps.length - 7 * tiles * tiles;
        expect(across).toBeLessThanOrEqual(2 * joints);
        expect(across).toBeGreaterThanOrEqual(joints);
      }
  });

  it("gives `carpet` eight times as many boxes of each next size, and edges only between the smallest boxes", () => {
    for (const depth of [1, 2, 3, 4]) {
      const g = board("carpet", 0, { depth, reach: 5 });
      const widths = Map.groupBy(g.nodes, (n) => n.box.w);
      expect([...widths].sort(([a], [b]) => b - a).map(([, list]) => list.length)).toEqual([1, 8, 64, 512].slice(0, depth));
      const smallest = Math.min(...widths.keys());
      const boxes = boxesOf(g);
      for (const id of pairs(g).flat()) expect(boxes.get(id)!.w, id).toBe(smallest);
    }
  });

  it("joins the steps of `staircase` at their corners, so each lane turns at each step", () => {
    const g = board("staircase", 1, { stairs: 4, steps: 7, tread: 50, rise: 30, lane: 20 });
    const boxes = boxesOf(g);
    for (let s = 0; s < 4; s++)
      for (let i = 0; i < 7; i++) {
        const b = boxes.get(`s${s}i${i}`)!;
        const next = boxes.get(`s${s}i${i + 1}`);
        const right = boxes.get(`s${s + 1}i${i}`);
        if (next) expect([next.x, next.y]).toEqual([b.x + b.w, b.y + b.h]);
        // The lane of a row is as wide as a step and `lane`. The next step takes the width of a step, so `lane` stays free.
        if (right) expect(right.x - (b.x + b.w)).toBe(50 + 20);
      }
  });

  it("starts each task of `task-plan` after the end of each task that it waits for", () => {
    for (const seed of SEEDS) {
      const g = board("task-plan", seed, { tasks: 60, needs: 4, day: 10 });
      const boxes = boxesOf(g);
      expect(new Set(g.nodes.map((n) => n.box.y)).size).toBe(60);
      expect(g.edges.length).toBeGreaterThan(40);
      for (const e of g.edges) {
        const [from, to] = [boxes.get(e.source.node)!, boxes.get(e.target.node)!];
        expect([e.source.port, e.target.port]).toEqual(["end", "start"]);
        expect(to.x - (from.x + from.w), e.id).toBeGreaterThanOrEqual(10);
        expect(to.y, e.id).toBeGreaterThan(from.y);
      }
    }
  });

  it("gives each commit of `commit-graph` its own row, one or two older parents, and a lane inside `lanes`", () => {
    for (const seed of SEEDS) {
      const g = board("commit-graph", seed, { commits: 80, lanes: 4, lane: 50 });
      const boxes = boxesOf(g);
      expect(new Set(g.nodes.map((n) => n.box.y)).size).toBe(80);
      expect(new Set(g.nodes.map((n) => n.box.x)).isSubsetOf(new Set([0, 50, 100, 150]))).toBe(true);
      const parents = Map.groupBy(pairs(g), ([child]) => child);
      expect(g.nodes.filter((n) => !parents.has(n.id)).map((n) => n.id)).toEqual(["c0"]);
      expect(Math.max(...[...parents.values()].map((p) => p.length))).toBe(2);
      for (const [child, parent] of pairs(g)) expect(boxes.get(parent)!.y, `${child} ${parent}`).toBeGreaterThan(boxes.get(child)!.y);
    }
  });

  it("gives `small-world` the plain ring with `rewire` 0, and about the given share of random ends", () => {
    const steps = (rewire: number): number[] => pairs(board("small-world", 3, { side: 20, near: 2, rewire })).map(([s, t]) => {
      const d = Math.abs(Number(s.slice(1)) - Number(t.slice(1)));
      return Math.min(d, 80 - d);
    });
    expect(Map.groupBy(steps(0), (d) => d)).toEqual(new Map([[1, Array(80).fill(1)], [2, Array(80).fill(2)]]));
    const far = steps(30).filter((d) => d > 2).length / 160;
    expect(far).toBeGreaterThan(0.2);
    expect(far).toBeLessThan(0.4);
  });

  it("crosses each two edges of a block of `reversal`, and no two edges with the block 1", () => {
    for (const seed of SEEDS)
      for (const [block, crossings] of [
        [1, 0],
        [5, 2 * 10 + 1],
        [12, 66],
      ] as const) {
        const g = board("reversal", seed, { lines: 12, block });
        expect(countCrossings(straightRouter.route(g).routes.map((r) => [r.points[0]!, r.points.at(-1)!] as const))[0], `${block} ${seed}`).toBe(crossings);
      }
  });

  it("routes each family with `corners` and `shared` and breaks no hard rule", () => {
    for (const { name: family } of BATCH_9)
      for (const name of ["corners", "shared"])
        for (const seed of SEEDS) {
          const g = board(family, seed);
          expect(checkProperties(g, ROUTERS.find((r) => r.name === name)!.route(g)), `${family} ${name} ${seed}`).toEqual([]);
        }
  });
});

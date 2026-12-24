import { randomInt } from "@mark1russell7/layout-contract";
import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { packedGridBoard } from "../cases.ts";
import type { Box } from "../geom.ts";
import type { Graph } from "../model.ts";
import { boxDisplacement, roomOrderFaults } from "../bench/measures/room.ts";
import { routeSeparation } from "../bench/measures/lanes.ts";
import { countOverlaps } from "../bench/links.ts";
import { farLinks, measureBoard } from "../bench/room.ts";
import { catalogOperators } from "../strategies/unscreened.ts";
import { openGaps, roomDemand, roomLinks, type Boxed, type Gap, type RoomLink } from "./index.ts";
import { gapLanes } from "./lanes.ts";

/** The names of the room strategies that move each box alone. */
export type MovingRoom = "gusset" | "seams" | "displace";

export const area = (nodes: readonly Boxed[]): number => {
  const size = (lo: (b: Box) => number, hi: (b: Box) => number): number => Math.max(...nodes.map((n) => hi(n.box))) - Math.min(...nodes.map((n) => lo(n.box)));
  return size((b) => b.x, (b) => b.x + b.w) * size((b) => b.y, (b) => b.y + b.h);
};
export const overlaps = (nodes: readonly Boxed[]): number => countOverlaps(nodes.map((n) => ({ id: n.id, ...n.box })));

/** This function runs a check on `count` random inputs. The name gives the seed. */
export function each(name: string, count: number, check: (int: (min: number, max: number) => number, at: number) => void): void {
  const random = mulberry32(seedOf(name));
  for (let at = 0; at < count; at++) check((min, max) => randomInt(random, min, max), at);
}
export type Int = (min: number, max: number) => number;
/** This function gives a random board with no overlap. Each cell of a 4 by 4 grid has one box of its own size and place, or no box. */
export const randomBoard = (int: Int): Boxed[] =>
  Array.from({ length: 16 }, (_, i) => ({ id: `n${i}`, box: { x: (i % 4) * 80 + int(0, 20), y: Math.floor(i / 4) * 80 + int(0, 20), w: int(20, 60), h: int(20, 60) } })).filter(() => int(0, 4) > 0);
export const randomLinks = (int: Int, items: readonly Boxed[]): RoomLink[] =>
  Array.from({ length: int(0, 24) }, () => ({ source: items[int(0, items.length - 1)]!.id, target: items[int(0, items.length - 1)]!.id })).filter((l) => l.source !== l.target);

/** This function adds the tests that each room strategy with moves of single boxes has. */
export function testMovingRoom(name: MovingRoom): void {
  describe(`the moves of single boxes of ${name}`, () => {
    it("makes no overlap on random boards, and gives the same gaps again", () => {
      const run = (items: readonly Boxed[], links: readonly RoomLink[]): Gap[] => catalogOperators[name].run({ items, links }, { ...catalogOperators[name].defaults, area: 100 });
      each(`alone ${name}`, 40, (int, at) => {
        const items = randomBoard(int);
        const links = randomLinks(int, items);
        const gaps = run(items, links);
        expect(overlaps(openGaps(items, gaps)), `board ${at}`).toBe(0);
        expect(run(items, links), `board ${at}`).toEqual(gaps);
      });
    });

    it("keeps the area of the packed board at 1.25, and an empty board stays empty", () => {
      const board = packedGridBoard();
      const { run, defaults } = catalogOperators[name];
      const nodes = openGaps(board.nodes, run({ items: board.nodes, links: roomLinks(board) }, defaults));
      expect(area(nodes) / area(board.nodes)).toBeLessThanOrEqual(1.25 + 1e-6);
      expect(area(nodes) / area(board.nodes)).toBeGreaterThan(1.2);
      expect(overlaps(nodes)).toBe(0);
      expect(run({ items: [], links: [] }, defaults)).toEqual([]);
    });
  });
}

/** The measures of one board after a room strategy. */
export interface RoomRead {
  readonly M1: number;
  readonly M2: number;
  readonly M3: number;
  /** The mean move of a box, without the move of the whole board. */
  readonly centered: number;
  readonly M4: number;
  readonly R12: number;
}

const free = { area: 100 };
/**
 * The measures of a room strategy with no limit of the area, on one board. The name `routes` is the baseline of the keep rules.
 * The value `maxGrowth` gives `routes` a limit, so a test can compare a strategy with `routes` at the same area.
 */
export const roomReads = (graph: Graph): ((name: "routes" | "squeeze" | "market" | MovingRoom, maxGrowth?: number) => RoomRead) => {
  const links = roomLinks(graph);
  return (name, maxGrowth = Infinity) => {
    const input = { items: graph.nodes, links };
    const gaps =
      name === "routes"
        ? roomDemand(graph.nodes, links, { maxGrowth })
        : name === "squeeze" || name === "market"
          ? catalogOperators[name].run(input, catalogOperators[name].defaults as never)
          : name === "seams"
            ? catalogOperators.seams.run(input, { ...catalogOperators.seams.defaults, ...free, seams: 200 })
            : catalogOperators[name].run(input, { ...catalogOperators[name].defaults, ...free } as never);
    const nodes = openGaps(graph.nodes, gaps);
    const mean = (k: "x" | "y"): number => nodes.reduce((s, n, i) => s + n.box[k] - graph.nodes[i]!.box[k], 0) / nodes.length;
    const [dx, dy] = [mean("x"), mean("y")];
    const board = { nodes, edges: graph.edges };
    const lanes = gapLanes(nodes, farLinks(board), { spacing: 4 });
    return {
      M1: area(nodes) / area(graph.nodes),
      M2: roomOrderFaults(graph.nodes, nodes),
      M3: boxDisplacement(graph.nodes, nodes, 1),
      centered: boxDisplacement(graph.nodes, nodes.map((n) => ({ ...n, box: { ...n.box, x: n.box.x - dx, y: n.box.y - dy } })), 1),
      M4: measureBoard(board, 4).laneThrough,
      R12: routeSeparation(lanes.map((x, i) => ({ edge: String(i), points: x.points }))),
    };
  };
};

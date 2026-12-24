import { describe, expect, it } from "vitest";
import { CASES, nestedGridBoard, packedGridBoard } from "../cases.ts";
import type { LevelLink, Node } from "../model.ts";
import { makeRoom, roomLinks } from "../room/index.ts";
import { gapLanes, LANE_ORDERS } from "../room/lanes.ts";
import { laneBound } from "./lane-bound.ts";
import { farLinks } from "./room.ts";

/** Four boxes with one gap from 10 to 30 on each axis. */
const boxes: Node[] = [0, 30].flatMap((x) => [0, 30].map((y) => ({ id: `${x}-${y}`, box: { x, y, w: 10, h: 10 } })));
const link = (...points: [number, number][]): LevelLink => ({ source: "0-0", target: "30-30", count: 1, points: points.map(([x, y]) => ({ x, y })) });

describe("laneBound (EDA-013)", () => {
  it("counts no crossing for two links that one order draws apart, and one crossing for two links that must cross", () => {
    // Both links turn into the gap from the left. The first one goes out to the left, below the second one, so the order can remove the crossing.
    const level = [link([10, 2], [20, 2], [20, 38], [10, 38]), link([10, 6], [20, 6], [20, 34], [10, 34])];
    const bad = [link([10, 2], [15, 2], [15, 38], [10, 38]), link([10, 6], [25, 6], [25, 34], [10, 34])];
    expect(laneBound(boxes, level, bad)).toEqual({ crossings: 2, least: 0, skipped: 0 });
    // The second link goes out to the other side, below the end of the first one: each order keeps one crossing.
    const forced = [link([10, 2], [20, 2], [20, 34], [30, 34]), link([30, 6], [20, 6], [20, 30], [10, 30])];
    const drawn = [link([10, 2], [15, 2], [15, 34], [30, 34]), link([30, 6], [25, 6], [25, 30], [10, 30])];
    expect(laneBound(boxes, forced, drawn)).toMatchObject({ least: 1, skipped: 0 });
  });

  const open = (board: { nodes: readonly Node[]; edges: Parameters<typeof farLinks>[0]["edges"] }) => ({ nodes: makeRoom(board.nodes, roomLinks(board), { gutter: 8, spacing: 4 }).items, edges: board.edges });
  it.each([
    ["packed-grid", open(packedGridBoard())],
    ["nested-grid", open(nestedGridBoard())],
    ["case-many-groups", CASES.find((c) => c.name === "case-many-groups")!.make()],
  ] as const)("does not depend on the lane order that it reads, and no order goes below it, on %s", (_name, board) => {
    const level = farLinks(board);
    const reads = LANE_ORDERS.map((order) => laneBound(board.nodes, level, gapLanes(board.nodes, level, { order })));
    expect(reads.map((r) => r.least)).toEqual(LANE_ORDERS.map(() => reads[0]!.least));
    for (const r of reads) {
      expect(r.skipped).toBe(0);
      expect(r.crossings).toBeGreaterThanOrEqual(r.least);
    }
    expect(reads[0]!.crossings).toBeGreaterThan(reads[2]!.crossings);
  });
});

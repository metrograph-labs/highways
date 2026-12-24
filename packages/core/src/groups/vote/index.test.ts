import { describe, expect, it } from "vitest";
import type { Graph, Node } from "../../model.ts";
import { allSections } from "../../sections.ts";
import { fixture, testGroupRule } from "../catalog.test-util.ts";
import { voteGroups } from "./index.ts";

testGroupRule("vote");

/** Four blocks of 16 boxes with a wide gap between the blocks. */
const blocks: Graph = {
  nodes: Array.from({ length: 64 }, (_, i): Node => {
    const b = i >> 4;
    return { id: `n${i}`, box: { x: (b % 2) * 1000 + (i % 4) * 60, y: (b >> 1) * 1000 + ((i >> 2) % 4) * 60, w: 40, h: 40 }, data: { group: `g${i % 2}` } };
  }),
  edges: [],
};

describe("the grouping rule vote (WILD-009)", () => {
  it("gives the groups that all rules agree on", () => {
    const top = voteGroups(blocks, { keys: 0 }).children;
    expect(top.map((s) => new Set(s.nodes.map((i) => i >> 4)).size)).toEqual([1, 1, 1, 1]);
    expect(top.map((s) => s.nodes.length)).toEqual([16, 16, 16, 16]);
  });

  it("reads the weight of each rule, and the rule keys votes only on a board with data groups", () => {
    const board = fixture("small-clustered");
    const show = (o: object): string => JSON.stringify(allSections(voteGroups(board, o)).map((s) => s.nodes));
    expect(show({ kd: 0, cut: 0 })).not.toBe(show({ quadtree: 0, cut: 0 }));
    const plain: Graph = { ...board, nodes: board.nodes.map(({ id, box }) => ({ id, box })) };
    expect(voteGroups(plain, { keys: 1 })).toEqual(voteGroups(plain, { keys: 0 }));
  });

  it("has fewer groups at each farther level with a larger ratio", () => {
    const board = fixture("small-clustered");
    expect(voteGroups(board, { ratio: 8 }).children.length).toBeLessThan(board.nodes.length / 8 + 1);
    expect(voteGroups({ nodes: board.nodes.slice(0, 3), edges: [] }).children).toEqual([]);
  });
});

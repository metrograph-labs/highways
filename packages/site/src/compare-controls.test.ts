import { createRegistry, getStrategy, STRATEGIES } from "@mark1russell7/highways";
import { describe, expect, it } from "vitest";
import { NO_EFFECT, outputOf, panelOf, searchControls, searched, shortListOf } from "./compare-controls.test-util.ts";
import { COMPARE_BOARDS, computePanels, PACKED_BOARD } from "./compare-data.ts";

describe("the controls of the compare page (EX2-FIX)", () => {
  it("each control of the first half changes the drawing or the measures, except the controls of the short list", () => {
    const { dead, strategies, checked } = searchControls(0, 2);
    expect(checked).toBeGreaterThan(100);
    expect(dead).toEqual(shortListOf(strategies));
  }, 120_000);

  it("has a strategy of the compare page for each entry of the short list, so one of the two halves reads it", () => {
    const names = new Set(searched().map((s) => s.strategy.name));
    expect(shortListOf(names)).toEqual(Object.keys(NO_EFFECT).sort());
  });

  it("gives the curve highway each option: jog quintic changes the lanes of the bundles", () => {
    const highway = getStrategy(STRATEGIES, "curve", "highway");
    const plain = panelOf("curve", highway, {});
    const arc = panelOf("curve", getStrategy(STRATEGIES, "curve", "arc"), {});
    // The lanes of a bundle bend as one, so the highway is not the curve `arc` of each lane.
    expect(plain.drawing.paths).not.toEqual(arc.drawing.paths);
    for (const options of [{ jog: "quintic" }, { jog: "cubic" }, { minRadius: 24 }]) expect(panelOf("curve", highway, { highway: options }).drawing.paths, JSON.stringify(options)).not.toEqual(plain.drawing.paths);
  }, 60_000);

  it("gives group keys to the boards, so the rule keys makes fewer groups than nodes and a far view that differs from the quadtree", () => {
    const registry = createRegistry([getStrategy(STRATEGIES, "group", "quadtree"), getStrategy(STRATEGIES, "group", "keys")]);
    // The packed board has no group keys and no collections, so the rule `keys` puts each box alone.
    for (const board of COMPARE_BOARDS.filter((b) => b.id !== PACKED_BOARD)) {
      const data = computePanels({ step: "group", board: board.id, options: {} }, { registry });
      const [quadtree, keys] = [data.panels[0]!, data.panels[1]!];
      const items = keys.measures.find((m) => m.key === "Z4.farItems")!.value;
      expect(items, board.id).toBeLessThan(board.nodes);
      expect(keys.drawing.groups.length, board.id).toBeGreaterThan(0);
      expect(outputOf(keys), board.id).not.toBe(outputOf(quadtree));
      expect(keys.drawing.groups, board.id).not.toEqual(quadtree.drawing.groups);
    }
  }, 60_000);
});

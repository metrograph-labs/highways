import { describe, expect, it } from "vitest";
import { FIXTURES, makeFixture } from "../fixtures.ts";
import { SEARCH_DEFAULTS, searchScore } from "../highways/search/index.ts";
import type { Graph, Result, Route } from "../model.ts";
import { ADAM_SCHEMA, adamRouter } from "../routers/adam/index.ts";
import { sharedRouter } from "../routers/shared.ts";
import { byCollection } from "../routers/trunks.ts";
import { defineStrategy } from "../strategies/model.ts";
import { BOARD_PORTFOLIO_SCHEMA, CROP_SCHEMA, FIREFLY_SCHEMA, SEARCH_SCHEMA } from "../strategies/schemas.ts";
import { swarmScore } from "../whole/fireflies/index.ts";
import { BOARD_PORTFOLIO_DEFAULTS, boardPortfolio, type PortfolioSetting } from "../whole/portfolio/index.ts";
import { CROSSING_COUNT_KINDS, choiceCrossings } from "./choice.ts";
import { routePairCrossings } from "./quality.ts";

const box = (id: string, x: number, y: number) => ({ id, box: { x, y, w: 10, h: 10 } });

/** A board with 3 edges from left to right and 2 edges from top to bottom. */
const board: Graph = {
  nodes: [...[0, 1, 2].flatMap((i) => [box(`l${i}`, 0, 80 + i * 20), box(`r${i}`, 200, 80 + i * 20)]), ...[0, 1].flatMap((i) => [box(`t${i}`, 90 + i * 20, 0), box(`b${i}`, 90 + i * 20, 200)])],
  edges: [
    ...[0, 1, 2].map((i) => ({ id: `h${i}`, source: { node: `l${i}` }, target: { node: `r${i}` } })),
    ...[0, 1].map((i) => ({ id: `v${i}`, source: { node: `t${i}` }, target: { node: `b${i}` } })),
  ],
};

/** The routes of the board with no shared line: 6 drawn crossings, 6 pairs. */
const apart: Route[] = [
  ...[0, 1, 2].map((i) => ({ edge: `h${i}`, points: [{ x: 10, y: 85 + i * 20 }, { x: 200, y: 85 + i * 20 }] })),
  ...[0, 1].map((i) => ({ edge: `v${i}`, points: [{ x: 95 + i * 20, y: 10 }, { x: 95 + i * 20, y: 200 }] })),
];

/** The routes of the board with one trunk for each side: 1 drawn crossing, and the same 6 pairs. */
const trunks: Route[] = [
  ...[0, 1, 2].map((i) => ({ edge: `h${i}`, points: [{ x: 10, y: 85 + i * 20 }, { x: 30, y: 105 }, { x: 180, y: 105 }, { x: 200, y: 85 + i * 20 }] })),
  ...[0, 1].map((i) => ({ edge: `v${i}`, points: [{ x: 95 + i * 20, y: 10 }, { x: 105, y: 30 }, { x: 105, y: 180 }, { x: 95 + i * 20, y: 200 }] })),
];

const setting = (name: string, routes: Route[]): PortfolioSetting => ({
  name,
  pipeline: { router: defineStrategy({ step: "router", name, describe: "Fixed routes.", defaults: {}, schema: {}, run: (): Result => ({ routes }) }) },
});

describe("the crossing count of a chooser", () => {
  it("counts the drawn crossings, or the pairs of routes that cross", () => {
    expect([apart, trunks].map((r) => choiceCrossings(board, r))).toEqual([6, 1]);
    expect([apart, trunks].map((r) => choiceCrossings(board, r, "pairs"))).toEqual([6, 6]);
  });

  it("changes the pick of a portfolio only when the shared lines are the one gain", () => {
    const list = [setting("apart", apart), setting("trunks", trunks)];
    const o = { ...BOARD_PORTFOLIO_DEFAULTS, ink: 0, detour: 0 };
    expect(boardPortfolio(board, list, o).pick).toBe("trunks");
    // The pairs are equal, so the tie goes to the earlier setting.
    expect(boardPortfolio(board, list, { ...o, crossingCount: "pairs" }).pick).toBe("apart");
  });

  it("changes the scores of `fireflies` and `search` by the crossing term alone", () => {
    const output = { graph: board, result: { routes: trunks } };
    expect(swarmScore(output, "pairs") - swarmScore(output)).toBeCloseTo((6 - 1) / 5, 9);
    const o = { ...SEARCH_DEFAULTS, crossingWeight: 1 };
    expect(searchScore(board, trunks, apart, o) - searchScore(board, trunks, apart, { ...o, crossingCount: "pairs" })).toBeCloseTo((6 - 1) / 5, 9);
    // With no crossing term, the option changes nothing.
    expect(searchScore(board, trunks, apart, { ...SEARCH_DEFAULTS, crossingCount: "pairs" })).toBe(searchScore(board, trunks, apart, SEARCH_DEFAULTS));
  });

  it("holds the pairs of `adam` at or below the pairs of `shared` with `pairs`", () => {
    const shared = sharedRouter({ name: "shared", rule: byCollection });
    const adam = adamRouter({ name: "adam", rule: byCollection, steps: 100, crossingCount: "pairs" });
    for (const spec of FIXTURES.slice(0, 2)) {
      const graph = makeFixture(spec);
      expect(routePairCrossings(adam.route(graph).routes).pairs, spec.name).toBeLessThanOrEqual(routePairCrossings(shared.route(graph).routes).pairs);
    }
  });

  it("is one option with one default in each chooser", () => {
    for (const schema of [BOARD_PORTFOLIO_SCHEMA, CROP_SCHEMA, FIREFLY_SCHEMA, SEARCH_SCHEMA, ADAM_SCHEMA]) expect(schema.crossingCount).toMatchObject({ type: "enum", values: CROSSING_COUNT_KINDS, default: "drawn" });
  });
});

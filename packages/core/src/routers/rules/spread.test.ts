import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { spreadSlopes } from "./spread.ts";
import type { Variable } from "./terms.ts";

/** This function gives the x part and the y part of a free point. */
const pointAt = (route: number, k: number): Variable[] => [1, 0].map((nx) => ({ route, k, last: k, nx, ny: 1 - nx, boxes: [] }));

describe("the spread of a step along its route (RULE-026)", () => {
  it("solves (I + s L) y = g along each row of free points", () => {
    const rows = fc.array(fc.array(fc.tuple(fc.integer({ min: -50, max: 50 }), fc.integer({ min: -50, max: 50 })), { minLength: 1, maxLength: 8 }), { minLength: 1, maxLength: 4 });
    fc.assert(
      fc.property(rows, fc.integer({ min: 0, max: 32 }), (board, s) => {
        const g = board.flat(2);
        const y = Float64Array.from(g);
        spreadSlopes(y, board.flatMap((row, route) => row.flatMap((_, i) => pointAt(route, i + 1))), s);
        let at = 0;
        for (const row of board) {
          for (let i = 0; i < 2 * row.length; i++) {
            const before = i < 2 ? 0 : y[at + i - 2]!;
            const after = i + 2 < 2 * row.length ? y[at + i + 2]! : 0;
            expect((1 + 2 * s) * y[at + i]! - s * (before + after)).toBeCloseTo(g[at + i]!, 8);
          }
          at += 2 * row.length;
        }
      }),
      { seed: seedOf("rules/spread"), numRuns: 200 },
    );
  });

  it("spreads along the whole of each route through a shared bend, and gives the bend the mean of its routes", () => {
    // The routes 0 and 1 have the bends 1, 2 and 3, and they share the bend 2.
    const shared = pointAt(0, 2).map((v) => ({ ...v, copies: [{ route: 1, k: 2 }] }));
    const variables = [...pointAt(0, 1), ...shared, ...pointAt(0, 3), ...pointAt(1, 1), ...pointAt(1, 3)];
    const [first, second] = [[10, 0, 0], [0, 0, 6]];
    const alone = [first, second].map((g) => {
      const y = Float64Array.from(g.flatMap((v) => [v, 0]));
      spreadSlopes(y, [1, 2, 3].flatMap((k) => pointAt(0, k)), 4);
      return y;
    });
    const y = Float64Array.from([10, 0, 0, 0, 0, 0, 0, 0, 6, 0]);
    spreadSlopes(y, variables, 4);
    const [a, b] = [alone[0]!, alone[1]!];
    [a[0]!, (a[2]! + b[2]!) / 2, a[4]!, b[0]!, b[4]!].forEach((v, i) => expect(y[2 * i]).toBeCloseTo(v, 12));
    // The slope of the last bend of the route 1 reaches its first bend, on the other side of the shared bend.
    expect(y[6]).toBeGreaterThan(0.1);
  });

  it("starts a new row after a point that stays", () => {
    const y = Float64Array.from([10, 0, 0, 0]);
    spreadSlopes(y, [...pointAt(0, 1), ...pointAt(0, 3)], 4);
    expect([...y]).toEqual([10 / 9, 0, 0, 0]);
  });
});

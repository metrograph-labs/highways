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

  it("starts a new row after a point that stays", () => {
    const y = Float64Array.from([10, 0, 0, 0]);
    spreadSlopes(y, [...pointAt(0, 1), ...pointAt(0, 3)], 4);
    expect([...y]).toEqual([10 / 9, 0, 0, 0]);
  });
});

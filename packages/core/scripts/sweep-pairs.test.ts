import { describe, expect, it } from "vitest";
import { pairSettings, spreadValues, type PairOption } from "./sweep-pairs.ts";

const option = (key: string, base: number, values: readonly number[]): PairOption => ({ key, base, values });

describe("the settings with two changed options", () => {
  it("have each pair of options one time, with each pair of their values", () => {
    const list = pairSettings([option("a", 0, [0, 1, 2]), option("b", 5, [4, 5]), option("c", 1, [1, 3])], 2);
    expect(list).toEqual([{ a: 1, b: 4 }, { a: 2, b: 4 }, { a: 1, c: 3 }, { a: 2, c: 3 }, { b: 4, c: 3 }]);
  });

  it("have no default value, because such a setting is a setting of one option", () => {
    const options = [option("a", 2, [1, 2, 3, 4]), option("b", 0, [0, 1])];
    for (const s of pairSettings(options, 3)) for (const o of options) expect(s[o.key]).not.toBe(o.base);
    expect(pairSettings([option("a", 1, [1]), option("b", 0, [0, 1])], 3)).toEqual([]);
  });

  it("have at most the count of the values of each option, with the two ends", () => {
    expect(spreadValues([1, 2, 3, 4, 5], 3)).toEqual([1, 3, 5]);
    expect(spreadValues([1, 2, 3, 4, 5], 2)).toEqual([1, 5]);
    expect(spreadValues([1, 2, 3, 4, 5], 1)).toEqual([3]);
    expect(spreadValues([1, 2], 3)).toEqual([1, 2]);
    expect(pairSettings([option("a", 0, [0, 1, 2, 3, 4]), option("b", 0, [0, 1, 2, 3, 4])], 2)).toHaveLength(4);
    expect(() => pairSettings([], 0)).toThrow("whole number");
  });
});

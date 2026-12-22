import { describe, expect, it } from "vitest";
import { unseenRate, unseenText } from "./rare.ts";

describe("the bound of an event that no input showed", () => {
  it("is the exact bound 1 - 0.05^(1/n)", () => {
    for (const n of [1, 10, 299, 5000]) expect(unseenRate(n)).toBeCloseTo(1 - 0.05 ** (1 / n), 9);
  });

  it("follows the rule of three on many inputs", () => {
    expect(unseenRate(1000) * 1000).toBeGreaterThan(2.98);
    expect(unseenRate(1000) * 1000).toBeLessThan(3);
  });

  it("needs 299 inputs for a rate below 1 in 100", () => {
    expect(unseenRate(298)).toBeGreaterThan(0.01);
    expect(unseenRate(299)).toBeLessThan(0.01);
  });

  it("claims nothing with no input", () => {
    expect(unseenRate(0)).toBe(1);
    expect(unseenText(299)).toContain("below 1.0%");
  });
});

import { describe, expect, it } from "vitest";
import { searchControls, shortListOf } from "./compare-controls.test-util.ts";

describe("the controls of the compare page (EX2-FIX)", () => {
  it("each control of the second half changes the drawing or the measures, except the controls of the short list", () => {
    const { dead, strategies, checked } = searchControls(1, 2);
    expect(checked).toBeGreaterThan(100);
    expect(dead).toEqual(shortListOf(strategies));
  }, 120_000);
});

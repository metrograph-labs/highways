import { describe, expect, it } from "vitest";
import { makeFixture, FIXTURES } from "../../fixtures.ts";
import { sharedWaysPlan } from "../shared-ways/index.ts";
import { sharedWaysAll } from "./index.ts";

describe("the highway strategy shared-ways-all", () => {
  it("gives the plan of `shared-ways` without a rule, so two edges of two collections can share a way", () => {
    const graph = makeFixture(FIXTURES.find((f) => f.name === "small-clustered")!);
    const plan = sharedWaysAll.run({ graph }, {});
    expect(plan).toEqual(sharedWaysPlan({ graph }, {}));
    expect(plan.highways.length).toBeGreaterThan(0);
  });
});

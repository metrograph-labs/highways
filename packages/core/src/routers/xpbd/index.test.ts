import { describe, expect, it } from "vitest";
import { drawnCrossings } from "../../bench/quality.ts";
import { clustered, hub } from "../../highways/fixtures.test-util.ts";
import { checkOptions } from "../../strategies/options.ts";
import { checkRules, descentFaults } from "../rules/index.ts";
import { sharedRouter } from "../shared.ts";
import { byCollection } from "../trunks.ts";
import { meanTurn } from "../turn.test-util.ts";
import { XPBD_DEFAULTS, XPBD_SCHEMA, xpbdRoutes, xpbdRules, xpbdStrategy } from "./index.ts";

const shared = sharedRouter({ name: "x", rule: byCollection });

describe("the router `xpbd` (RULE-022)", () => {
  it("has a legal rule file that ends with the hard rules", () => {
    const set = xpbdRules({ ...XPBD_DEFAULTS, least: 4 });
    expect([...checkRules(set), ...descentFaults(set, "projection")]).toEqual([]);
    expect(set.rules.map((r) => r.hard === true)).toEqual([false, false, false, true, true]);
    expect(xpbdRules({ ...XPBD_DEFAULTS, pull: 0, apart: 0 }).rules.map((r) => r.term)).toEqual(["hold", "gap"]);
    expect(Object.keys(XPBD_SCHEMA)).toEqual(Object.keys(XPBD_DEFAULTS));
    expect(checkOptions(xpbdStrategy as never, { least: -1 })).not.toEqual([]);
  });

  it("keeps the routes of `shared` with no passes", () => {
    const base = shared.route(clustered);
    expect(xpbdRoutes(clustered, base, { steps: 0 })).toBe(base);
  });

  it("lowers the turn of the routes by 4% or more on a board of clusters, with no added crossing", () => {
    for (const graph of [hub, clustered]) {
      const base = shared.route(graph);
      const out = xpbdStrategy.run(graph, XPBD_DEFAULTS);
      // On the board `hub` the routes are almost straight, and the hard gap to the boxes adds turn.
      if (graph === clustered) expect(meanTurn(out)).toBeLessThan(0.96 * meanTurn(base));
      // The count rounds each point, so it reads some touches of `shared` as crossings. A touch that opens then leaves the count.
      expect(drawnCrossings(out.routes.map((r) => r.points))).toBeLessThanOrEqual(drawnCrossings(base.routes.map((r) => r.points)));
    }
  });
});

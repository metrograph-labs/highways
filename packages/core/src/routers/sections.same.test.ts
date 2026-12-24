import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkRoutes, falseThrough } from "../bench/measures/through-check.ts";
import { CASES } from "../cases.ts";
import { FIXTURES, makeFixture } from "../fixtures.ts";
import { highwaysRegistry } from "../families/index.ts";
import type { Graph } from "../model.ts";
import { laneRoutes, runKey, segmentsOf } from "../segments.ts";
import { sectionsRouter, type SectionsOptions } from "./sections.ts";
import { withoutRoom } from "./without-room.ts";

/**
 * The digests of the results of version 0.1.2. A host app pins `^0.1.2`, so a change that only makes the router faster
 * keeps each digest. A digest covers the routes, the shared runs, the levels with their links, the run keys and the lane routes.
 * ER3a changed the level links of three digests: `case-dense-groups` with both options, and `small-clustered` with the options `site`.
 * Those links went through other groups before. The routes, the runs, the run keys and the lane routes did not change.
 * ER3b changed the routes of the boards whose edges took the hubs out and back.
 * ER3c changed only the points of the level links of each digest except `small-clustered` with the options `site`.
 * Those links go through the groups, not around the outer edge.
 * CORNER-REACH added the field `through`, which the digest leaves out. So each digest stays, and the routes did not change.
 * PLUG-OUT-BLOCKED changed three digests of the options `site`: `LADDER_DIGESTS` gives them. With `outSteps: false`, each digest of this list stays.
 *
 * The containment test then read the pad of a box in the next bucket of the grid. That changed the 4 digests of the options `site` on `case-dense-groups` and `small-clustered`.
 * SITE-HUB-THROUGH changed 4 routes of the options `site` on the boards of the families, and no digest of this file.
 * ROUTE-TIE changed the four digests of `case-hub-chain` and `case-many-groups`, and the digest of `case-many-groups` in `LADDER_DIGESTS`.
 * The walk back of the corner search breaks a tie by geometry.
 */
const DIGESTS: Readonly<Record<string, string>> = {
  "case-dense-groups/site": "a1a4fd2c9acd9d56f8da6675d9ff95c487acec6a42c423026912beb0ba196536",
  "case-dense-groups/sections": "a638f60af7058efa5987786dab7801ffeeab99025de4798a41320e6305e607e9",
  "case-hub-chain/site": "865ad107a81344683a6bd57793c7154e23dd6860c286163f03652d12c3f75f2e",
  "case-hub-chain/sections": "a835718eed2fc3f68f76b0efa0a61fcc91514ebe45367fb382471ae2c9cc64c8",
  "case-many-groups/site": "11a3ddae261c96011c7d5f9f7ed169a541c2fb8086c5057edf54ac182964084a",
  "case-many-groups/sections": "9b28030972c3d867504b706f4e7c797276bd832c55fb235c401cff396c4a0a17",
  "small-clustered/site": "86b29c178a6d926fcb6fa4882ef8cae90ae7f5331e4c866834ac621a5be9231a",
  "small-clustered/sections": "e9a0ee8fb9ba1785b0fb1aa5f60d3cc3af989f9b096be81e35c44e7febf654ba",
};

/**
 * The digests of the boards where the margin of 20 closes a gap that exists (PLUG-OUT-BLOCKED).
 * The routes through boxes go from 19 to 0, 66 to 0 and 5 to 0. The level links read the routes, so they change too.
 * On `case-dense-groups`, the level links also read the pad of a box in the next bucket. So this digest holds both changes.
 */
const LADDER_DIGESTS: Readonly<Record<string, string>> = {
  "case-dense-groups/site": "de73748ff75ab5ed194d0e75415a85b6d8d9afd437b6f383198ce63a2b655eaf",
  "case-many-groups/site": "0c6dfbabbb99aee2e62966dab7813de785d511b0c9c9c41881d084079c832ff4",
  "small-clustered/site": "e401ccbe32944924ab7aa78a67530dad33de71d69ea2df167b89a9a4629dd805",
};

/** The options of the router of the example boards of the site, and the defaults. */
const OPTIONS: readonly SectionsOptions[] = [
  { name: "site", margin: 20, stretch: 3, cap: 6 },
  { name: "sections" },
];

const GRAPHS: readonly [string, () => Graph][] = [
  ...CASES.map((c): [string, () => Graph] => [c.name, c.make]),
  ["small-clustered", () => makeFixture(FIXTURES.find((f) => f.name === "small-clustered")!)],
];

/** This function gives the digest of the result of a router on a graph, with the data that a host app reads from it. */
function digest(graph: Graph, options: SectionsOptions): string {
  // The field `room` tells the free room of a way and moves no route. With no room, the lanes keep their old form, so each digest also pins that form.
  const result = withoutRoom(sectionsRouter(options).route(graph));
  const segments = segmentsOf(result);
  const keys = segments.segments.filter((s) => s.count > 1).map((s) => runKey(s.edges));
  const lanes = laneRoutes(segments, new Set(keys), 2.4, 16);
  // The fields `through` and `near` (THIN-GAP) are reports on a route, not parts of it. Without them, each digest still pins the same route.
  return createHash("sha256").update(JSON.stringify({ result, keys, lanes }, (key, value: unknown) => (key === "through" || key === "near" ? undefined : value))).digest("hex");
}

describe("the output of the sections router", () => {
  for (const [name, make] of GRAPHS)
    for (const options of OPTIONS)
      it(`stays the same on ${name} with the options ${options.name}`, () => {
        const key = `${name}/${options.name}`;
        expect(digest(make(), options)).toBe(LADDER_DIGESTS[key] ?? DIGESTS[key]);
        expect(digest(make(), { ...options, outSteps: false })).toBe(DIGESTS[key]);
      });

  it("gives the route with no way at the margin of 20 a way, and leaves no route through a box", () => {
    const site = OPTIONS[0]!;
    const through = (graph: Graph, outSteps: boolean): number => {
      const checks = checkRoutes(graph, sectionsRouter({ ...site, outSteps }).route(graph).routes);
      expect(checks.filter(falseThrough).map((c) => c.edge)).toEqual([]);
      return checks.filter((c) => c.marked).length;
    };
    expect(GRAPHS.map(([, make]) => through(make(), false))).toEqual([19, 0, 66, 5]);
    expect(GRAPHS.map(([, make]) => through(make(), true))).toEqual([0, 0, 0, 0]);
  });

  it("gives a hub way that goes through a box the direct way, when the direct way goes through none (SITE-HUB-THROUGH)", () => {
    // On these boards, the hub way of each edge went through a box with the options `site`. The direct way goes through none.
    const cases: readonly [string, number, string][] = [
      ["thin-bars", 1, "e12"],
      ["thin-bars", 2, "e16"],
      ["comb", 0, "e11"],
      ["comb", 2, "e1"],
    ];
    const registry = highwaysRegistry();
    for (const [family, seed, edge] of cases) {
      const graph = registry.generate(family, seed).graph;
      const checks = checkRoutes(graph, sectionsRouter(OPTIONS[0]!).route(graph).routes);
      expect(checks.find((c) => c.edge === edge)?.marked, `${family}/${seed} ${edge}`).toBe(false);
    }
  });
});

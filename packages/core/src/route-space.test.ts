import { createHash } from "node:crypto";
import { SHAPE_KIND_IDS, canonicalConfig, checkConfig, checkSpace, configId, enumerateSpace, spaceShapeKinds, spaceSize, type StrategySpace } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { exactBoard } from "./bench/screen/exact-set.ts";
import { sharedWaysAll } from "./highways/shared-ways-all/index.ts";
import { CASES } from "./cases.ts";
import { census } from "./census.test-util.ts";
import { FIXTURES, makeFixture, type FixtureKind } from "./fixtures.ts";
import { gateStrategy } from "./highways/gates/model.ts";
import { stretchGate } from "./highways/gates/stretch/index.ts";
import { highwayRouterStrategy } from "./highways/router.ts";
import { sharedStretchStrategy } from "./lane-orders/stretch/router.ts";
import type { Graph, Result } from "./model.ts";
import { PORTFOLIO_CAPS, PORTFOLIO_RULES } from "./portfolio/bands.ts";
import { portfolioStrategy, routePortfolio } from "./portfolio/router.ts";
import { configOfMember, ROUTE_SPACE_LEFT_OUT, ROUTE_SPACE_MISFITS, ROUTE_SPACE_NOT_DRAWN, routeConfig, routeDrawSpace, routeSpace } from "./route-space.ts";
import { adamStrategy, annealingStrategy, attractionStrategy, canalStrategy, nudgeStrategy, repelStrategy, rerouteStrategy, ROUTERS, rulesStrategy, springsStrategy, tightStrategy } from "./routers/index.ts";
import { seamsStrategy } from "./routers/seams/index.ts";
import { highwayStrategies } from "./strategies/builtins.ts";
import { asRouter, findStrategy, listStrategies, type Strategy } from "./strategies/model.ts";
import { BASELINE_STRATEGIES, KEYED_STRATEGIES, OPT_IN_STRATEGIES, UNSCREENED_STRATEGIES } from "./strategies/opt-in.ts";

// STAGE-DATA: the routers of today as named points of `routeSpace`. Made-up boards only.

const named = routeSpace.named!;

/** The routers and the plans that a draw leaves out, in the order of their points. */
const NOT_DRAWN = ["one-trunk", "perimeter", "border-walk", "image", "rip-up", "angle-cross", "stress", "drainage", "branched", "vascular", "colonies", "multilevel", "skeleton", "energy", "xpbd", "best-response", "elbow", "around"] as const;

/** This function gives a keyed router, or a keyed plan as its router through `follow`. */
function keyedRouter(name: string): Strategy<"router", object> {
  const router = findStrategy(KEYED_STRATEGIES, "router", name) as Strategy<"router", object> | undefined;
  return router ?? (highwayRouterStrategy(findStrategy(KEYED_STRATEGIES, "highway", name) as unknown as Strategy<"highway", object>) as Strategy<"router", object>);
}

/** The router table of today: the routers of `ROUTERS`, then each highway strategy through `follow`, then the opt-in routers with `portfolio`, the control `shared-ways-all`, and the routers of `NOT_DRAWN`. */
const TABLE: ReadonlyMap<string, (graph: Graph) => Result> = new Map([
  ...ROUTERS.map((r) => [r.name, (g: Graph) => r.route(g)] as const),
  ...Object.values(highwayStrategies).map((s) => [s.name, (g: Graph) => asRouter(highwayRouterStrategy(s as Strategy<"highway", object>)).route(g)] as const),
  [sharedStretchStrategy.name, (g: Graph) => asRouter(sharedStretchStrategy).route(g)] as const,
  [portfolioStrategy.name, (g: Graph) => asRouter(portfolioStrategy).route(g)] as const,
  ...[adamStrategy, annealingStrategy, attractionStrategy, canalStrategy, nudgeStrategy, repelStrategy, rerouteStrategy, rulesStrategy, springsStrategy, tightStrategy, seamsStrategy].map(
    (s) => [s.name, (g: Graph) => asRouter(s as Strategy<"router", object>).route(g)] as const,
  ),
  [sharedWaysAll.name, (g: Graph) => asRouter(highwayRouterStrategy(sharedWaysAll)).route(g)] as const,
  ...NOT_DRAWN.map((name) => [name, (g: Graph) => asRouter(keyedRouter(name)).route(g)] as const),
]);

/** This function gives a small board. A fifth of its nodes has a fixed plug, as on the board small-clustered. */
const small = (kind: FixtureKind, nodes: number, seed: number) => [`${kind}-${nodes}-${seed}`, (): Graph => makeFixture({ name: kind, kind, nodes, edgesPerNode: 2, seed, fixedPorts: 0.2 })] as const;

/**
 * The boards of the census have 96 to 150 nodes, and the 113 points have 106 different results on them.
 * The four small boards of the main check have 107. They do not tell `shared-ways` from `lanes`, and the large boards do.
 * They tell `power` from `corners` and `seams`, and `portfolio` from `shared`, and the large boards do not.
 */
const LARGE: readonly (readonly [string, () => Graph])[] = [
  ...CASES.map((c) => [c.name, c.make] as const),
  ["small-clustered", () => makeFixture(FIXTURES.find((f) => f.name === "small-clustered")!)],
];
const SMALL: readonly (readonly [string, () => Graph])[] = [small("collections", 24, 2), small("clustered", 12, 4), small("clustered", 10, 4), small("hubs", 12, 4)];

/** This function gives the text of a result. The run keys and the lane routes come from the result alone, so two equal texts have equal lanes too. */
const digest = (result: Result): string => createHash("sha256").update(JSON.stringify(result)).digest("hex");

describe("routeSpace (STAGE-DATA)", () => {
  it("is a good space with 8 stages, and checkConfig accepts each named point", () => {
    expect(checkSpace(routeSpace)).toEqual([]);
    expect(Object.isFrozen(routeSpace)).toBe(true);
    expect(routeSpace.stages.map((s) => s.name)).toEqual(["grouping", "plugs", "routing", "gate", "lane-order", "smoothing", "levels", "combine"]);
    for (const [name, config] of Object.entries(named)) expect(checkConfig(routeSpace, config), name).toEqual([]);
  });

  it("has each row of the router table as a named point or a misfit, and no portfolio in the stage `routing`", () => {
    const rows = [...TABLE.keys()];
    expect(rows.filter((r) => !(r in named) && !(r in ROUTE_SPACE_MISFITS))).toEqual([]);
    expect(Object.keys(named).filter((n) => !TABLE.has(n))).toEqual([]);
    expect(routeSpace.stages.find((s) => s.name === "routing")!.options.some((o) => o.id === "portfolio")).toBe(false);
  });

  // The router table above is a list by hand. So this test reads the registry.
  it("has each keyed router and each keyed plan as a named point or a misfit, and no misfit that is a point", () => {
    const keyed = [...listStrategies(KEYED_STRATEGIES, "router"), ...listStrategies(KEYED_STRATEGIES, "highway")].map((s) => s.name);
    expect(keyed.filter((n) => !(n in named) && !(n in ROUTE_SPACE_MISFITS))).toEqual([]);
    expect(Object.keys(ROUTE_SPACE_MISFITS).filter((n) => n in named || !keyed.includes(n))).toEqual([]);
    for (const [name, reason] of Object.entries(ROUTE_SPACE_MISFITS)) expect(configOfMember(name)).toEqual({ ok: false, reason });
  });

  // ROUTE-POINTS: a consumer races each keyed router by its config, and a draw of a screen gets no control and no router that waits for a screen.
  it("has a point with typed params for each router that a draw leaves out, and no misfit", () => {
    expect(ROUTE_SPACE_MISFITS).toEqual({});
    expect(Object.keys(ROUTE_SPACE_NOT_DRAWN)).toEqual([...NOT_DRAWN]);
    const routing = routeSpace.stages.find((s) => s.name === "routing")!.options;
    for (const name of NOT_DRAWN) {
      expect(configOfMember(name), name).toEqual({ ok: true, config: canonicalConfig(routeSpace, named[name]!) });
      expect(routing.find((o) => o.id === name)!.params.map((p) => p.name), name).toEqual(Object.keys(keyedRouter(name).schema ?? {}));
      expect(ROUTE_SPACE_NOT_DRAWN[name]!.length, name).toBeGreaterThan(20);
    }
  });

  // A router that gets a time from CI moves to `OPT_IN_STRATEGIES`. Then its row must leave the list, or no draw has it.
  // The plan of the first grammar screen has measured times of its draw. So a router from after that plan waits here for the record of the screen.
  const AFTER_SCREEN = ["energy", "xpbd"];

  it("leaves out of a draw the baselines, the strategies with no time from CI and the routers that wait for the grammar screen, and no other one", () => {
    const names = (list: readonly { step: string; name: string }[]): string[] => list.filter((s) => s.step === "router" || s.step === "highway").map((s) => s.name);
    const left = [...names(BASELINE_STRATEGIES), ...names(UNSCREENED_STRATEGIES), ...AFTER_SCREEN];
    // The control `shared-ways-all` is `shared-ways` with the key `all`, and it has no option of its own.
    expect(Object.keys(ROUTE_SPACE_NOT_DRAWN).sort()).toEqual(left.filter((n) => n !== "shared-ways-all").sort());
    expect(names(OPT_IN_STRATEGIES).filter((n) => n in ROUTE_SPACE_NOT_DRAWN)).toEqual(AFTER_SCREEN);
    for (const name of AFTER_SCREEN) expect(ROUTE_SPACE_NOT_DRAWN[name], name).toContain("It has a time from CI.");
    expect(names(OPT_IN_STRATEGIES).filter((n) => n !== "portfolio" && !(n in routeDrawSpace.named!))).toEqual(AFTER_SCREEN);
  });

  it("gives each param of these points to its router", { timeout: 60_000 }, () => {
    // The small board shows the effect of 58 of the 77 params, and the board case-hub-chain shows 60.
    const make = census(CASES.find((c) => c.name === "case-hub-chain")!.make, small("clustered", 10, 4)[1]);
    const ids = new Set<string>();
    let count = 0;
    let moved = 0;
    for (const name of NOT_DRAWN) {
      const strategy = keyedRouter(name);
      const plain = digest(strategy.run(make(), {}));
      for (const p of routeSpace.stages.find((s) => s.name === "routing")!.options.find((o) => o.id === name)!.params) {
        if (p.when !== undefined) continue;
        const other = p.kind === "bool" ? !p.default : p.kind === "enum" ? p.values!.find((v) => v !== p.default)! : p.default === p.max ? p.min! : p.max!;
        const config = { space: "highways", stages: { ...named[name]!.stages, routing: { option: name, params: { [p.name]: other } } } };
        const own = digest(strategy.run(make(), { [p.name]: other }));
        expect(digest(routeConfig(make(), config)), `${name}.${p.name}`).toBe(own);
        if (own !== plain) moved++;
        ids.add(configId(routeSpace, config));
        count++;
      }
    }
    expect(ids.size).toBe(count);
    expect(count).toBeGreaterThan(40);
    // More than half of the params change a route of this board, so a point that drops its params fails above.
    expect(moved).toBeGreaterThan(count / 2);
  });

  it("draws from routeDrawSpace no router of the list, and each config keeps its id", () => {
    expect(checkSpace(routeDrawSpace)).toEqual([]);
    const options = (space: StrategySpace): string[] => space.stages.find((s) => s.name === "routing")!.options.map((o) => o.id);
    // The list is the end of the options, so the place of each other option does not change.
    expect([...options(routeDrawSpace), ...NOT_DRAWN]).toEqual(options(routeSpace));
    expect([...Object.keys(routeDrawSpace.named!), ...NOT_DRAWN]).toEqual(Object.keys(named));
    expect(JSON.stringify(routeDrawSpace.constraints)).not.toMatch(new RegExp(`"(${NOT_DRAWN.join("|")})"`));
    const drawn = [...enumerateSpace(routeDrawSpace, { mode: "sample", n: 200, seed: 1, draw: "walk" })];
    expect(drawn.filter((c) => (c.stages["routing"]?.option ?? "") in ROUTE_SPACE_NOT_DRAWN)).toEqual([]);
    for (const c of drawn) {
      expect(checkConfig(routeSpace, c)).toEqual([]);
      expect(configId(routeSpace, c)).toBe(configId(routeDrawSpace, c));
    }
  });

  it("draws no value of a param that waits for the first grammar screen, and `routeSpace` keeps the value", () => {
    const guards = (space: StrategySpace): unknown => {
      const guard = space.stages.find((s) => s.name === "routing")!.options.find((o) => o.id === "rules")!.params.find((p) => p.name === "guard")!;
      return guard.kind === "enum" ? guard.values : undefined;
    };
    expect(guards(routeSpace)).toEqual(["board", "routes", "moves"]);
    expect(guards(routeDrawSpace)).toEqual(["board", "routes"]);
  });

  // The 3 numbers of layout-stack: the base size, the rows that share a configId and the misfits.
  it("has no two rows with one configId", () => {
    const ids = new Set(Object.values(named).map((c) => configId(routeSpace, c)));
    expect(ids.size).toBe(Object.keys(named).length);
  });

  // The record `docs/research/space-size/record.json` holds the count of `spaceSize`, and `scripts/space-size.test.ts` examines it.

  it("gives one id for two spellings of one config", () => {
    const short = { space: "highways", stages: { routing: { option: "corridors" } } };
    expect(configId(routeSpace, short)).toBe(configId(routeSpace, named["corridors"]!));
    const long = { space: "highways", stages: { routing: { option: "sections", params: { limitStretch: true, stretch: 2 } }, grouping: { option: "quadtree" }, "lane-order": { option: "run" }, levels: { option: "depths" }, gate: null } };
    expect(canonicalConfig(routeSpace, long)).toEqual(canonicalConfig(routeSpace, named["sections"]!));
  });

  it("refuses a config with a break, and routes a gate after a plan", { timeout: 60_000 }, () => {
    const bad = { space: "highways", stages: { routing: { option: "straight" }, "lane-order": { option: "run" } } };
    expect(() => routeConfig(CASES[0]!.make(), bad)).toThrow(RangeError);
    expect(() => routeConfig(CASES[0]!.make(), { space: "highways", stages: { routing: { option: "shared-ways" }, gate: { option: "stretch" } } })).toThrow(/not grouping=null/);
    const gated = { ...named["shared-ways"]!, stages: { ...named["shared-ways"]!.stages, gate: { option: "stretch" } } };
    expect(digest(routeConfig(CASES[0]!.make(), gated))).toBe(digest(asRouter(highwayRouterStrategy(gateStrategy(highwayStrategies["shared-ways"], stretchGate))).route(CASES[0]!.make())));
  });

  // SHAPE-SUPPORTS: each router reads a node as its box.
  it("declares that each option supports only boxes", () => {
    for (const stage of routeSpace.stages) for (const o of stage.options) expect(o.supports, `${stage.name}/${o.id}`).toEqual({ shape: ["rect"] });
    expect(checkSpace(routeSpace, { kinds: SHAPE_KIND_IDS })).toEqual([]);
    expect(spaceShapeKinds(routeSpace, { kinds: SHAPE_KIND_IDS })).toEqual(["rect"]);
  });

  it("draws the same configs for boxes as with no shape, and none for circles", () => {
    const draw = { mode: "sample", n: 40, seed: 7, draw: "walk" } as const;
    expect(enumerateSpace(routeSpace, { ...draw, shapes: ["rect"] })).toEqual(enumerateSpace(routeSpace, draw));
    expect(spaceSize(routeSpace, { levels: 1, shapes: ["rect"] })).toEqual(spaceSize(routeSpace, { levels: 1 }));
    expect(() => enumerateSpace(routeSpace, { ...draw, shapes: ["circle"] })).toThrow(RangeError);
  });

  it("lists the options that the space does not hold, with a reason", () => {
    expect(Object.keys(ROUTE_SPACE_LEFT_OUT).sort()).toEqual(["corners.trueShapes", "keys.key", "keys.split", "portfolio.budgetMs", "portfolio.hashes", "portfolio.k", "portfolio.maxMembers", "sections.hubTest", "soft-keys.attributes"]);
  });

  it("routes the point `portfolio` with each rule and each cap as the portfolio router", { timeout: 120_000 }, () => {
    // The 6 pairs of a rule and a cap give 6 different outputs on this board.
    const make = (): Graph => exactBoard("hubs", 18, 1);
    const ids = new Set<string>();
    const digests = new Set<string>();
    for (const rule of PORTFOLIO_RULES) {
      for (const cap of PORTFOLIO_CAPS) {
        const config = { space: "highways", stages: { combine: { option: "portfolio", params: { rule, cap }, members: [] } } };
        expect(checkConfig(routeSpace, config)).toEqual([]);
        const own = digest(routeConfig(make(), config));
        expect(own).toBe(digest(routePortfolio(make(), { rule, cap }).result));
        digests.add(own);
        ids.add(configId(routeSpace, config));
      }
    }
    expect(ids.size).toBe(PORTFOLIO_RULES.length * PORTFOLIO_CAPS.length);
    // Each pair has its own routes, so a decoder that drops a param fails here.
    expect(digests.size).toBe(PORTFOLIO_RULES.length * PORTFOLIO_CAPS.length);
  });

  it("refuses a portfolio with a list of members, or with another stage", () => {
    const refused = (stages: Record<string, unknown>): string[] => checkConfig(routeSpace, { space: "highways", stages } as never).map((b) => b.claim);
    const combine = { option: "portfolio", members: [] };
    expect(refused({ combine: { option: "portfolio", members: [named["shared"]!] } })).toContain("members");
    expect(refused({ combine, routing: { option: "shared" } })).toContain("meta");
    expect(refused({ combine: { ...combine, params: { cap: 1.3 } } })).toContain("param");
  });

  it("keeps the id of each config of version 1 of the space, and the default sample has no portfolio", () => {
    const before: StrategySpace = { ...routeSpace, version: "1", stages: routeSpace.stages.filter((s) => s.name !== "combine"), named: Object.fromEntries(Object.entries(named).filter(([n]) => n !== "portfolio")) };
    for (const [name, config] of Object.entries(before.named!)) expect(configId(routeSpace, config), name).toBe(configId(before, config));
    const drawn = [...enumerateSpace(routeSpace, { mode: "sample", n: 40, seed: 1, draw: "walk" })];
    expect(drawn).toHaveLength(40);
    expect(drawn.filter((c) => c.stages["combine"] != null)).toEqual([]);
  });

  it("gives the route hash of the router of today for each named point and each board", { timeout: 600_000 }, () => {
    const differ: string[] = [];
    const own = new Map<string, string>();
    for (const [board, make] of census(LARGE, SMALL)) {
      for (const [name, config] of Object.entries(named)) {
        const hash = digest(routeConfig(make(), config));
        if (hash !== digest(TABLE.get(name)!(make()))) differ.push(`${board}/${name}`);
        own.set(name, `${own.get(name) ?? ""} ${hash}`);
      }
    }
    expect(differ).toEqual([]);
    // A point with the routes of another point fails above only on a board that tells the two apart.
    expect(new Set(own.values()).size).toBeGreaterThanOrEqual(106);
  });
});

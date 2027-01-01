import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkCatalog, parseStrategyCatalog, writeStrategyCatalog, type CatalogCheckOptions, type ParamRoute, type RegistryEntry } from "@mark1russell7/layout-contract";
import * as contract from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import * as core from "../src/index.ts";
import { exactBoard } from "../src/bench/screen/exact-set.ts";
import { CENSUS } from "../src/census.test-util.ts";
import { routeSpace } from "../src/route-space.ts";
import { MEMBER_FORMS } from "../src/portfolio/members.ts";
import { MEMBER_STEP, strategyCatalog } from "../src/strategies/catalog.ts";
import type { AnyStrategy, Strategy } from "../src/strategies/model.ts";
import { BASELINE_STRATEGIES, KEYED_STRATEGIES, keyOfStrategy, OPT_IN_STRATEGIES, UNSCREENED_STRATEGIES } from "../src/strategies/opt-in.ts";
import { findStrategy } from "../src/strategies/model.ts";
import { boardsOf, boardsOfEntry, CATALOG_ENTRIES, CATALOG_STRATEGIES, runFacts, runOnBoard, type RunFacts } from "./strategy-catalog.ts";

/** The count of the params of the space that set no option of their own entry: each switch of an option, and the gap of the plugs of the stage option `facing`. */
const SPACE_ONLY = 10;

/** The facts of the last run of each entry, by key. The probes and the case of the two processes read them, so they start no run of their own. */
const lastRun = new Map<string, RunFacts>();

/** This function runs the strategy of an entry and keeps the facts of the run. */
const runNow = (key: string): RunFacts => {
  const s = strategyOf(key);
  const facts = runFacts(s, boardsOfEntry(key, s));
  lastRun.set(key, facts);
  return facts;
};
const factsOf = (key: string): RunFacts => lastRun.get(key) ?? runNow(key);

const optIn = new Set<AnyStrategy>([...OPT_IN_STRATEGIES, ...UNSCREENED_STRATEGIES, ...BASELINE_STRATEGIES]);
const members = Object.keys(MEMBER_FORMS);
const registry: readonly RegistryEntry[] = [...CATALOG_ENTRIES].map(([key, s]) => ({
  key,
  defaults: s.defaults as Readonly<Record<string, unknown>>,
  optIn: optIn.has(s) || key.startsWith(`${MEMBER_STEP}/`),
  baseline: BASELINE_STRATEGIES.includes(s),
  ...(s.maxNodes === undefined ? {} : { limits: { nodes: { max: s.maxNodes } } }),
  run: () => runNow(key).hash,
}));

const strategyOf = (key: string): AnyStrategy => {
  const found = CATALOG_ENTRIES.get(key);
  if (found === undefined) throw new Error(`The catalog has no strategy ${key}.`);
  return found;
};

/** This function gives the entry of a routing option: a router with its name, or the plan with its name. */
const routingKey = (id: string): string => (findStrategy(KEYED_STRATEGIES, "router", id) === undefined ? `highway/${id}` : `router/${id}`);

/** The statement of how each place of the space reaches the options of the catalog. The space has the same rules in `routerOf`. */
function routesOfSpace(): Record<string, ParamRoute> {
  const routes: Record<string, ParamRoute> = {
    "grouping/quadtree": { strategy: "router/sections" },
    "grouping/kd": { strategy: "group/kd" },
    "grouping/cut": { strategy: "group/cut" },
    "grouping/agglomerative": { strategy: "group/agglomerative" },
    "grouping/leiden": { strategy: "group/leiden" },
    "grouping/pack": { strategy: "group/pack" },
    "grouping/data-keys": { strategy: "group/keys" },
    "grouping/edge-key": { strategy: "router/shared" },
    "plugs/facing.plugGap": { spaceOnly: "The router `corners` has this option. The strategy `facing` of the step `plugs` has none." },
    "plugs/side.plugGap": { spaceOnly: "The router `corners` has this option. The strategy `side` of the step `plugs` has none." },
    "lane-order/bundle": { strategy: "router/shared", fixed: { laneOrder: "bundle" } },
    "lane-order/run": { strategy: "router/shared", fixed: { laneOrder: "run" } },
    "lane-order/stretch": { strategy: "router/shared", fixed: { laneOrder: "bundle" } },
    "lane-order/stretch.order": { option: "stretchOrder" },
    "smoothing/smooth": { strategy: "router/corners", fixed: { smooth: true } },
    "combine/portfolio": { strategy: "router/portfolio" },
  };
  for (const stage of routeSpace.stages) {
    for (const option of stage.options) {
      const name = `${stage.name}/${option.id}`;
      if (stage.name === "routing") routes[name] = { strategy: routingKey(option.id) };
      else if (stage.name === "gate") routes[name] = { strategy: `highway/corridors+${option.id}` };
      else if (stage.name === "plugs" && option.id.startsWith("rule-")) routes[name] = { strategy: `plugs/${option.id.slice(5)}` };
      for (const param of option.params) {
        const [key, source] = param.name.split(":");
        if (source !== undefined) routes[`${name}.${param.name}`] = { option: key!, value: (on) => (on === true ? [source] : undefined) };
        else if (/^(?:set|limit)[A-Z]/u.test(param.name) && typeof param.default === "boolean") routes[`${name}.${param.name}`] = { spaceOnly: "The param turns the option after it on or off." };
      }
    }
  }
  return routes;
}

/** The steps whose input is a graph with edges to route. */
const ROUTED: readonly string[] = ["router", "whole", "plugs", "highway", "levels"];

/**
 * This function runs `owner` with `choice` in its option. A rule of a group or of a level goes to a router that reads it.
 * A choice is a name and not a size, so a board of 12 boxes shows a refusal. The census job tries each board of the step.
 */
function refusesChoice(owner: string, option: string, choice: string): boolean {
  const s = strategyOf(owner) as Strategy;
  const value = strategyOf(choice);
  const router = option === "group" || option === "levels" ? { router: strategyOf("router/sections") } : {};
  try {
    for (const graph of ROUTED.includes(s.step) && !CENSUS ? [exactBoard("clustered", 12, 1)] : boardsOf(s.step)) runOnBoard(s as AnyStrategy, graph, { ...(s.step === "whole" ? router : {}), [option]: value });
    return false;
  } catch {
    return true;
  }
}

const options: CatalogCheckOptions = {
  spaces: [routeSpace],
  paramRoutes: routesOfSpace(),
  probes: [
    { field: "nodePositions", value: "host", refuses: (key) => factsOf(key).moves },
    { field: "nodePositions", value: "engine", refuses: (key) => { const { moves } = factsOf(key); return moves === undefined ? undefined : !moves; } },
  ],
  refusesChoice,
};

describe("the strategy catalog", () => {
  it("has one entry for each strategy with a key and each member of the portfolio, and breaks no rule against the live engine", () => {
    const check = checkCatalog(strategyCatalog, registry, options);
    expect(check.faults).toEqual([]);
    expect(strategyCatalog.strategies).toHaveLength(CATALOG_STRATEGIES.length + members.length);
    // A curve strategy gets a polyline and no node, so no run can examine who owns the positions.
    const curves = CATALOG_STRATEGIES.filter((s) => s.step === "curve").length;
    expect(check.notRun).toHaveLength(2 * curves);
    expect(check.notRun.every((line) => line.startsWith("curve/"))).toBe(true);
    expect(check.notMatched).toEqual([]);
    expect(check.spaceOnly).toHaveLength(SPACE_ONLY);
    // The test runs each strategy two times and each choice of a strategy option one time. The probes read the facts of those runs.
  }, 300_000);

  it("gives the same outputs in two separate processes and in this one", () => {
    const line = (): string => {
      const run = spawnSync(process.execPath, [fileURLToPath(new URL("./strategy-catalog.ts", import.meta.url))], { encoding: "utf8" });
      expect(run.status, run.stderr).toBe(0);
      return run.stdout;
    };
    const first = line();
    // The test program is a process of its own, so one other process is enough for the main check. The census job starts two.
    if (CENSUS) expect(line()).toBe(first);
    const hashes = JSON.parse(first) as Record<string, string>;
    expect(hashes).toEqual(Object.fromEntries([...CATALOG_ENTRIES.keys()].map((key) => [key, factsOf(key).hash])));
    for (const entry of strategyCatalog.strategies) expect(entry.deterministic, entry.key).toBe(hashes[entry.key] !== undefined);
  }, 120_000);

  it("finds a false claim: a strategy with a random output, a wrong owner of the positions and a wrong default", () => {
    const only = strategyCatalog.strategies.filter((e) => e.key === "group/kd");
    const live = registry.filter((e) => e.key === "group/kd");
    let calls = 0;
    const random = checkCatalog({ engine: "highways", strategies: only }, [{ ...live[0]!, run: () => String(calls++) }]);
    expect(random.faults).toEqual(['group/kd: "deterministic" is true, and two runs differ.']);
    const moved = only.map((e) => ({ ...e, supports: { nodePositions: ["engine"] } }));
    expect(checkCatalog({ engine: "highways", strategies: moved }, live, { probes: options.probes! }).faults).toHaveLength(2);
    expect(checkCatalog({ engine: "highways", strategies: only }, [{ ...live[0]!, defaults: { ...live[0]!.defaults, cap: 1 } }]).faults).toHaveLength(1);
  });

  it("names each option that starts a clock, and each such option has no default or the default 0", () => {
    const noted = strategyCatalog.strategies.filter((e) => e.determinismNote !== undefined);
    expect(noted.map((e) => e.key)).toEqual(["router/portfolio", "whole/board-portfolio"]);
    for (const entry of noted) {
      const key = /option `(\w+)`/u.exec(entry.determinismNote!)![1]!;
      expect(entry.options[key], `${entry.key} ${key}`).toBeDefined();
      expect(entry.options[key]!.default ?? 0).toBe(0);
    }
  });

  it("marks the baselines and the opt-in strategies, and keeps the names of the plans in the list options", () => {
    const baselines = strategyCatalog.strategies.filter((e) => e.baseline === true);
    expect(baselines.map((e) => e.key).sort()).toEqual(BASELINE_STRATEGIES.map(keyOfStrategy).sort());
    expect(baselines.every((e) => e.optIn)).toBe(true);
    expect(strategyCatalog.strategies.filter((e) => e.optIn)).toHaveLength(optIn.size + members.length);
    for (const [key, option] of [["highway/select", "generators"], ["highway/consensus", "members"], ["highway/search", "pool"], ["highway/hub-arcs", "generators"]] as const) {
      const entry = strategyCatalog.strategies.find((e) => e.key === key)!;
      const declaration = entry.options[option]!;
      expect(entry.kind, key).toBe("composite");
      expect(declaration.type === "list" && declaration.of?.type === "enum" ? declaration.of.values : [], key).toContain("shared-ways");
    }
  });

  it("has a record for each member of the portfolio: its settings, its kind and its node limit", () => {
    const records = new Map(strategyCatalog.strategies.filter((e) => e.step === MEMBER_STEP).map((e) => [e.id, e]));
    expect([...records.keys()]).toEqual(members);
    expect(records.get("shared-flow-a06-p3")).toMatchObject({ key: "member/shared-flow-a06-p3", kind: "single", describe: "The router `shared` with `cost` flow, `alpha` 0.6 and `passes` 3.", options: {} });
    expect(records.get("shared")!.describe).toBe("The router `shared` at its defaults.");
    expect(records.get("w2c:zipper+stretch-b1.1")).toMatchObject({ kind: "composite", describe: "The highway strategy `zipper+stretch` with `budget` 1.1." });
    // A member with the options of its plan has the declarations of that plan.
    expect(records.get("hw:cubu")!.options).toEqual(strategyCatalog.strategies.find((e) => e.key === "highway/cubu")!.options);
    for (const [id, e] of records) expect(e.limits["nodes"]?.max, id).toBe(CATALOG_ENTRIES.get(e.key)!.maxNodes);
  });

  it("writes a file that a reader of the contract takes, with the version of the package", () => {
    const text = writeStrategyCatalog(strategyCatalog, "1.2.3");
    const parsed = parseStrategyCatalog(JSON.parse(text));
    expect(parsed.ok && parsed.catalog.version).toBe("1.2.3");
    expect(parsed.ok && parsed.catalog.strategies).toHaveLength(CATALOG_STRATEGIES.length + members.length);
  });
});

describe("the option declarations of the core", () => {
  it("are the functions of the contract, under the same names", () => {
    for (const name of ["checkSchema", "clampOptions", "listOptions", "optionDefaults", "sweepGrid", "sweepOf", "sweepValues"] as const) expect(core[name], name).toBe(contract[name]);
  });
});

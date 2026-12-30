import { canonicalConfig, checkConfig, configId } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { exactBoard } from "./bench/screen/exact-set.ts";
import { resultHash } from "./bench/screen/exercise.ts";
import { inputGraph } from "./bench/screen/forms.ts";
import { SCREEN_V3, screenInputs } from "./bench/screen/set.ts";
import { census } from "./census.test-util.ts";
import { ambiguityGate } from "./highways/gates/ambiguity/index.ts";
import { breakEvenGate } from "./highways/gates/breakeven/index.ts";
import { gateStrategy } from "./highways/gates/model.ts";
import { stretchGate } from "./highways/gates/stretch/index.ts";
import type { Graph } from "./model.ts";
import { MEMBER_FORMS, portfolioMember, type MemberForm } from "./portfolio/members.ts";
import { configOfMember, MEMBER_MISFITS, routeConfig, routeSpace } from "./route-space.ts";
import { highwayStrategies, routerStrategies } from "./strategies/builtins.ts";
import { asRouter, type Strategy } from "./strategies/model.ts";
import { OPT_IN_STRATEGIES } from "./strategies/opt-in.ts";
import { checkOptions, type OptionIssue } from "./strategies/options.ts";

const GATES = { stretch: stretchGate, breakeven: breakEvenGate, ambiguity: ambiguityGate } as const;

/** This function checks the options of a member form against the schema of the strategy that reads them. A form with no option gives no issue. */
function formIssues(form: MemberForm): OptionIssue[] {
  if (form[0] === "highway") return [];
  if (form[0] === "gate") {
    const gated = gateStrategy(highwayStrategies[form[1]] as Strategy<"highway", object>, GATES[form[2]] as Parameters<typeof gateStrategy>[1]);
    return form[3] === undefined ? [] : checkOptions(gated, { budget: form[3] });
  }
  if (form[0] === "plan") return checkOptions(highwayStrategies[form[1]] as Strategy<"highway", object>, form[2]);
  return checkOptions(routerStrategies[form[0]] as Strategy<"router", object>, form[1]);
}

// MEMBER-POINTS: the point of each member of the portfolio in `routeSpace`. Made-up boards only.

const names = Object.keys(MEMBER_FORMS);
const points = names.map((name) => [name, configOfMember(name)] as const);

/** A small board of `screen-v3` where the gate `stretch` changes the plan of `cubu`. The 4 exact boards have no such plan. */
const stretchBoard = (): Graph => inputGraph(screenInputs(SCREEN_V3).find((i) => i.id === "screen-v3/tiny-uniform/s1")!);

/** The five boards. The case of each member reads three of them in the main check, and each one in the census job. */
const boards = [exactBoard("clustered", 10, 0), exactBoard("hubs", 18, 1), exactBoard("clustered", 30, 2), exactBoard("hubs", 40, 3), stretchBoard()];
const read = boards.filter((_, i) => census(true, i !== 2 && i !== 3));

describe("configOfMember (MEMBER-POINTS)", () => {
  // On the 4 exact boards, `w3d:cubu+stretch` gives the hash of its base. On the fifth board, each gated form with a base member differs on 1 board or more.
  it("gives the routes of the member of the same name, on five boards", { timeout: 300_000 }, () => {
    const differ: string[] = [];
    for (const [name, point] of points) {
      if (!point.ok) continue;
      for (const g of read) {
        if (resultHash(routeConfig(g, point.config)) !== resultHash(asRouter(portfolioMember(name)!).route(g))) differ.push(`${name} on ${g.nodes.length} nodes`);
      }
    }
    expect(differ).toEqual([]);
  });

  it("changes a route of the base member with each gate, on one of the boards or more", { timeout: 300_000 }, () => {
    const same: string[] = [];
    for (const [name, form] of Object.entries(MEMBER_FORMS)) {
      const base = form[0] === "gate" ? portfolioMember(`hw:${form[1]}`) : undefined;
      if (base === undefined) continue;
      if (boards.every((g) => resultHash(asRouter(portfolioMember(name)!).route(g)) === resultHash(asRouter(base).route(g)))) same.push(name);
    }
    expect(same).toEqual([]);
  });

  it("has options in each form that the schema of its strategy accepts", () => {
    expect(Object.entries(MEMBER_FORMS).flatMap(([name, form]) => formIssues(form).map((i) => `${name}: ${i.message}`))).toEqual([]);
  });

  it("has a row of MEMBER_MISFITS for each refused form, and no other row", () => {
    const refused = points.flatMap(([name, point]) => (point.ok ? [] : [name]));
    expect(refused.sort()).toEqual(Object.keys(MEMBER_MISFITS).sort());
    for (const name of refused) expect(configOfMember(name)).toEqual({ ok: false, reason: MEMBER_MISFITS[name] });
  });

  it("gives canonical configs with no break, and one id for each point", () => {
    const ids = new Set<string>();
    for (const [name, point] of points) {
      if (!point.ok) continue;
      expect(checkConfig(routeSpace, point.config), name).toEqual([]);
      expect(canonicalConfig(routeSpace, point.config), name).toEqual(point.config);
      ids.add(configId(routeSpace, point.config));
    }
    expect(ids.size).toBe(points.filter(([, point]) => point.ok).length);
  });

  it("gives the point of the stage `combine` for `portfolio`, and a reason for an unknown name", () => {
    expect(MEMBER_FORMS["portfolio"]).toBeUndefined();
    expect(configOfMember("portfolio")).toEqual({
      ok: true,
      config: canonicalConfig(routeSpace, { space: "highways", stages: { combine: { option: "portfolio", params: { rule: "collection", cap: 1.5 }, members: [] } } }),
    });
    expect(configOfMember("no-such-member")).toEqual({ ok: false, reason: "The name no-such-member is not a member of MEMBER_FORMS or a named point." });
  });

  // The list of the opt-in routers comes from the registry. A bench of another package reads the same registry, so each router of it has a row there.
  it("gives a point to each opt-in router, and a row of the misfits is not enough", () => {
    expect(OPT_IN_STRATEGIES.map((s) => s.name).filter((name) => !configOfMember(name).ok)).toEqual([]);
  });

  it("gives the named point for a router name without a form, for example the opt-in routers", () => {
    const routers = [...OPT_IN_STRATEGIES.map((s) => s.name).filter((name) => name !== "portfolio"), "shared-ways-all"];
    for (const name of routers) {
      expect(MEMBER_FORMS[name], name).toBeUndefined();
      expect(configOfMember(name), name).toEqual({ ok: true, config: canonicalConfig(routeSpace, routeSpace.named![name]!) });
    }
    expect(configOfMember("shared-ways-all")).toEqual(configOfMember("hw:shared-ways-all"));
    expect(configOfMember("w3a:diffusion-l3").ok).toBe(true);
  });
});

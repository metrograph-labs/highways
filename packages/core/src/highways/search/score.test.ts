import { describe, expect, it } from "vitest";
import { inputGraph } from "../../bench/screen/forms.ts";
import { EXACT_CROSSINGS, picksAll } from "../../bench/measures/sample.ts";
import { screenInputs } from "../../bench/screen/set.ts";
import { census } from "../../census.test-util.ts";
import { rng } from "../../fixtures.ts";
import { polylineLength, type Point } from "../../geom.ts";
import type { Graph, Route } from "../../model.ts";
import { WORK } from "../../work.ts";
import { tidyPlan } from "../base.ts";
import { flows, hub } from "../fixtures.test-util.ts";
import { follow, Follower } from "../follow.ts";
import { candidatePlan } from "../select/index.ts";
import { SEARCH_DEFAULTS, searchPlan, searchRun, searchScore, type SearchOptions, type SearchStep } from "./index.ts";
import { ScoreKeeper } from "./score.ts";

/** The options with each term of the score on. */
const ALL: SearchOptions = { ...SEARCH_DEFAULTS, crossingWeight: 0.3, turnWeight: 1, inkBase: "first" };

/** The same options with the count of the pairs of routes that cross. */
const PAIRS: SearchOptions = { ...ALL, crossingCount: "pairs" };

/** The inputs of this test. Gate (c) of `scripts/search-work.ts` reads each input of the screen, also the inputs with 300 edges. */
const inputs = screenInputs()
  .filter((i) => /tiny-uniform|hub-chain|packed-grid\/s0/.test(i.id))
  .map((i) => ({ id: i.id, graph: inputGraph(i) }));

/** This function gives the steps of a search, with the JSON text of the routes and the runs of each plan. */
function steps(graph: Graph, o: SearchOptions, full: boolean): { run: ReturnType<typeof searchRun>; seen: { n: number; score: number; accepted: boolean; text: string }[] } {
  const seen: { n: number; score: number; accepted: boolean; text: string }[] = [];
  const run = searchRun({ graph }, o, (s: SearchStep) => seen.push({ n: s.n, score: s.score, accepted: s.accepted, text: JSON.stringify(s.result) }), { full });
  return { run, seen };
}

describe("the kept routes and the kept score of the search", () => {
  it("gives the same scores, routes, runs, work and plan as the full measures on inputs of the screens", () => {
    expect(inputs.length).toBe(5);
    for (const { id, graph } of [...inputs, { id: "flows", graph: flows }]) {
      // The options `PAIRS` are `ALL` with another count of the crossings, so the main check reads them only on the boards with 100 edges or fewer.
      for (const o of [SEARCH_DEFAULTS, ALL, PAIRS].slice(0, census(3, graph.edges.length > 100 ? 2 : 3))) {
        const all = { ...o, evaluations: 10 };
        const full = steps(graph, all, true);
        expect(steps(graph, all, false), id).toEqual(full);
        expect(searchPlan({ graph }, all), id).toEqual(full.run.plan);
        // A budget stops at the same plan, because the work of a kept route counts.
        const budget = { ...all, work: full.run.work / 2 / 1_000_000 };
        expect(searchPlan({ graph }, budget), id).toEqual(searchRun({ graph }, budget, undefined, { full: true }).plan);
      }
    }
  }, 120_000);

  it("routes again only the edges of the highway that changes", () => {
    const graph = hub;
    const plan = tidyPlan(candidatePlan({ graph }, "quickbundles"));
    expect(plan.highways.length).toBeGreaterThan(1);
    const follower = new Follower(graph);
    follower.follow({ highways: [] });
    follower.follow(plan);
    const { routed, ordered } = follower;
    // The same plan again routes no edge and orders no run.
    expect(follower.follow(plan)).toEqual(follow(graph, plan));
    expect([follower.routed, follower.ordered]).toEqual([routed, ordered]);
    // Without one highway, only the edges of that highway can change.
    const less = tidyPlan({ highways: plan.highways.slice(1) });
    expect(follower.follow(less)).toEqual(follow(graph, less));
    const members = new Set(plan.highways[0]!.members.map((m) => m.edge)).size;
    expect(members).toBeLessThan(graph.edges.length);
    expect(follower.routed - routed).toBeLessThanOrEqual(members);
    // The plan before is still there.
    const now = follower.routed;
    follower.follow(plan);
    expect(follower.routed).toBe(now);
  });

  it("gives the bits of the full score for routes on a lattice that change a few at a time, and counts less", () => {
    const R = rng(7);
    const n = 24;
    const m = 60;
    const graph: Graph = {
      nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, box: { x: 200 * (i % 6), y: 200 * Math.floor(i / 6), w: 40, h: 20 } })),
      edges: Array.from({ length: m }, (_, i) => ({ id: `e${i}`, source: { node: `n${Math.floor(R() * n)}` }, target: { node: `n${Math.floor(R() * n)}` } })),
    };
    // The points are near a lattice, some a small part of the grain off it. Thus routes share segments that are not equal in their bits.
    const walk = (): Point[] => {
      let [x, y] = [Math.floor(R() * 6), Math.floor(R() * 5)];
      const out: Point[] = [];
      const count = Math.floor(R() * 9);
      for (let k = 0; k < count; k++) {
        out.push({ x: 100 * x + (R() < 0.3 ? 0.03 * R() : 0), y: 100 * y + (R() < 0.3 ? 0.03 * R() : 0) });
        x += Math.floor(R() * 3) - 1;
        y += Math.floor(R() * 3) - 1;
      }
      return out;
    };
    const routeOf = (edge: string): Route => ({ edge, points: walk() });
    const first = graph.edges.map((e) => routeOf(e.id));
    const firstLength = first.reduce((s, r) => s + polylineLength(r.points), 0);
    for (const o of [SEARCH_DEFAULTS, ALL, { ...ALL, ambiguityWeight: 0 }, { ...ALL, angleWeight: 0 }]) {
      const keeper = new ScoreKeeper(graph, first, firstLength, o);
      let routes = first;
      let counted = 0;
      for (let step = 0; step < 60; step++) {
        const from = WORK.score;
        const full = searchScore(graph, routes, first, o);
        const work = WORK.score - from;
        const score = keeper.score(routes);
        expect(Object.is(score, full), `${step}: ${score} ${full}`).toBe(true);
        expect(WORK.score - from - work, `${step}`).toBe(work);
        if (step === 0) counted = keeper.counted;
        routes = routes.map((r) => (R() < 0.04 ? routeOf(r.edge) : r));
      }
      if (o.ambiguityWeight > 0) {
        expect(counted).toBeGreaterThan(0);
        expect(keeper.counted).toBeLessThan(60 * n * 0.75);
      }
      if ((o.crossingWeight ?? 0) > 0) expect(keeper.compared).toBeGreaterThan(0);
    }
  }, 60_000);

  it("gives the bits of the full score when the count of the crossings and the ambiguity use a sample", () => {
    const R = rng(3);
    const n = 1100;
    const graph: Graph = {
      nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, box: { x: 100 * (i % 40), y: 100 * Math.floor(i / 40), w: 40, h: 20 } })),
      edges: Array.from({ length: census(400, 100) }, (_, i) => ({ id: `e${i}`, source: { node: `n${Math.floor(R() * n)}` }, target: { node: `n${Math.floor(R() * n)}` } })),
    };
    const routeOf = (edge: string, count: number): Route => ({ edge, points: Array.from({ length: count }, () => ({ x: 20 * Math.floor(R() * 200), y: 20 * Math.floor(R() * 140) })) });
    const small = graph.edges.map((e) => routeOf(e.id, 4));
    const large = small.map((r, i) => (i < 40 ? routeOf(r.edge, 560) : r));
    // Above these two sizes the count and the ambiguity use a sample. The long routes alone are above the first size.
    expect(large.slice(0, 40).reduce((s, r) => s + r.points.length - 1, 0)).toBeGreaterThan(EXACT_CROSSINGS);
    expect(picksAll(n, {})).toBe(false);
    const keeper = new ScoreKeeper(graph, small, 0, { ...ALL, inkBase: "routes" });
    // The way to a sample and the way back are the two changes of the method. The census job also reads a second sample after the way back.
    const lists = [small, large, small, large.map((r, i) => (i === 3 ? small[3]! : r))];
    for (const routes of lists.slice(0, census(4, 3))) {
      expect(keeper.score(routes)).toBe(searchScore(graph, routes, small, { ...ALL, inkBase: "routes" }));
    }
  }, 60_000);
});

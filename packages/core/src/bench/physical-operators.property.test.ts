// The invariants of the seven physical operators of RULE-056 to RULE-062 and of the routers `energy`, `xpbd` and `best-response` (RULE-022, RULE-023, WILD-024), on random boards and with random options.
// The ends of each edge stay, no route goes through a box, the order of the edges changes nothing, and the same input gives the same bytes.
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { hubSpringGroups } from "../groups/hub-springs/index.ts";
import { depthLevels } from "../levels/depths/index.ts";
import { dividedLevels } from "../levels/divided/index.ts";
import { nudgeLevels } from "../levels/nudge/index.ts";
import { repelLevels } from "../levels/repel/index.ts";
import type { Graph, Level, Route } from "../model.ts";
import { dividedEnds } from "../plugs/divided/index.ts";
import { facingEnds } from "../plugs/facing/index.ts";
import { cornersRouter } from "../routers/corners.ts";
import { bestResponseStrategy } from "../routers/best-response/index.ts";
import { energyStrategy } from "../routers/energy/index.ts";
import { multilevelRoutes, multilevelStrategy } from "../routers/multilevel/index.ts";
import { sectionsRouter } from "../routers/sections.ts";
import { sharedRouter } from "../routers/shared.ts";
import { skeletonStrategy } from "../routers/skeleton/index.ts";
import { straightRouter } from "../routers/straight.ts";
import { byCollection } from "../routers/trunks.ts";
import { xpbdStrategy } from "../routers/xpbd/index.ts";
import { allSections, buildSections, type Section } from "../sections.ts";
import type { LevelInput, PlugPair, Strategy } from "../strategies/model.ts";
import { checkOptions } from "../strategies/options.ts";
import { catalogOperators } from "../strategies/unscreened.ts";
import { checkLevels, checkProperties } from "./properties.ts";
import { randomBoard, randomOptions } from "./random-boards.test-util.ts";

/** One operator: its strategy, its output in an order that does not depend on the edges, and the check of one output. */
interface Operator {
  readonly strategy: Strategy;
  /** The options that stay fixed. A small number of steps keeps a run short. */
  readonly fixed?: object;
  readonly output: (graph: Graph, options: object) => unknown;
  readonly check: (graph: Graph, output: unknown, options: object) => void;
}

const byEdge = <T extends { readonly edge: string }>(list: readonly T[]): T[] => [...list].sort((a, b) => (a.edge < b.edge ? -1 : 1));
const endsOf = (list: readonly Route[]): unknown[] => byEdge(list).map((r) => [r.edge, r.points[0], r.points.at(-1)]);

/** This function gives the operator of a router. Each route starts and stops where a route of one of the routers `bases` does. */
function router(strategy: Strategy<"router">, bases: (graph: Graph) => readonly (readonly Route[])[], fixed: object): Operator {
  return {
    strategy: strategy as unknown as Strategy,
    fixed,
    output: (graph, options) => byEdge(strategy.run(graph, options).routes),
    check: (graph, output) => {
      const routes = output as Route[];
      expect(checkProperties(graph, { routes })).toEqual([]);
      const known = bases(graph).map((b) => endsOf(b).map((e) => JSON.stringify(e)));
      endsOf(routes).forEach((e, i) => {
        expect(known.map((k) => k[i])).toContain(JSON.stringify(e));
      });
    },
  };
}

/** This function gives the operator of a level strategy. The items and the ends of its links are those of `depths`. */
function levels(strategy: Strategy<"levels">, run: (input: LevelInput, options: object) => Level[], fixed: object): Operator {
  const input = (graph: Graph): LevelInput => ({ graph, root: buildSections(graph.nodes, { cap: 2 }), routes: straightRouter.route(graph).routes });
  const sorted = (list: readonly Level[]): Level[] => list.map((l) => ({ ...l, links: [...l.links].sort((a, b) => (JSON.stringify([a.source, a.target, a.points]) < JSON.stringify([b.source, b.target, b.points]) ? -1 : 1)) }));
  const ends = (list: readonly Level[]): unknown[] => list.map((l) => [l.items, l.links.map((k) => JSON.stringify([k.source, k.target, k.count, k.points[0], k.points.at(-1)])).sort()]);
  return {
    strategy: strategy as unknown as Strategy,
    fixed,
    output: (graph, options) => sorted(run(input(graph), options)),
    check: (graph, output) => {
      const base = depthLevels(input(graph));
      const out = output as Level[];
      // A link of `depths` can go through an item, and it then has the field `through`. So the test compares with `depths`.
      expect(out.map((l) => l.links.reduce((n, k) => n + (k.through?.length ?? 0), 0)).every((n, i) => n <= base[i]!.links.reduce((m, k) => m + (k.through?.length ?? 0), 0))).toBe(true);
      expect(checkLevels(graph, out)).toEqual(checkLevels(graph, base));
      expect(ends(out)).toEqual(ends(base));
    },
  };
}

const shared = sharedRouter({ name: "shared", rule: byCollection });
const corners = cornersRouter({ name: "corners" });

const OPERATORS: Readonly<Record<string, Operator>> = {
  // A route that goes through a box gets its route of `corners`, with the plugs of `corners`.
  multilevel: router(multilevelStrategy as unknown as Strategy<"router">, (graph) => [straightRouter.route(graph).routes, corners.route(graph).routes], { rounds: 4 }),
  "multilevel, only the forces": {
    strategy: multilevelStrategy as unknown as Strategy,
    fixed: { rounds: 4 },
    output: (graph, options) => byEdge(multilevelRoutes(graph, straightRouter.route(graph).routes, options).routes),
    check: (graph, output) => {
      expect(endsOf(output as Route[])).toEqual(endsOf(straightRouter.route(graph).routes));
    },
  },
  skeleton: router(skeletonStrategy as unknown as Strategy<"router">, (graph) => [shared.route(graph).routes], {}),
  energy: router(energyStrategy as unknown as Strategy<"router">, (graph) => [shared.route(graph).routes], { steps: 20 }),
  xpbd: router(xpbdStrategy as unknown as Strategy<"router">, (graph) => [shared.route(graph).routes], { steps: 5 }),
  "best-response": router(bestResponseStrategy as unknown as Strategy<"router">, (graph) => [corners.route(graph).routes], {}),
  "hub-springs": {
    strategy: catalogOperators.hubSprings as unknown as Strategy,
    fixed: { cap: 2 },
    output: (graph, options) => hubSpringGroups(graph, options),
    check: (graph, output, options) => {
      const root = output as Section;
      for (const { cell, hub } of allSections(root)) if (hub) expect(hub.x >= cell.x && hub.x < cell.x + cell.w && hub.y >= cell.y && hub.y < cell.y + cell.h).toBe(true);
      expect(root.nodes).toHaveLength(graph.nodes.length);
      const out = sectionsRouter({ name: "sections-springs", group: catalogOperators.hubSprings, groupOptions: options }).route(graph);
      expect(checkProperties(graph, out)).toEqual([]);
    },
  },
  divided: {
    strategy: catalogOperators.divided as unknown as Strategy,
    output: (graph, options) => byEdge(dividedEnds({ graph }, options)),
    check: (graph, output, options) => {
      const pairs = output as PlugPair[];
      const facing = byEdge(facingEnds({ graph }));
      expect(pairs.map((p) => [p.edge, p.source.normal, p.target.normal])).toEqual(facing.map((p) => [p.edge, p.source.normal, p.target.normal]));
      const box = new Map(graph.nodes.map((n) => [n.id, n.box]));
      for (const p of pairs) {
        const e = graph.edges.find((x) => x.id === p.edge)!;
        for (const [node, { point, normal }] of [[e.source.node, p.source], [e.target.node, p.target]] as const) {
          const b = box.get(node)!;
          // The plug is on the side of its box that the normal points out of.
          expect(normal.x === 0 ? point.y : point.x).toBe(normal.x === 0 ? (normal.y < 0 ? b.y : b.y + b.h) : normal.x < 0 ? b.x : b.x + b.w);
          expect(normal.x === 0 ? point.x >= b.x && point.x <= b.x + b.w : point.y >= b.y && point.y <= b.y + b.h).toBe(true);
        }
      }
      expect(checkProperties(graph, cornersRouter({ name: "corners", plug: catalogOperators.divided, plugOptions: options }).route(graph))).toEqual([]);
    },
  },
  "levels/repel": levels(catalogOperators.repel, repelLevels, { iterations: 5 }),
  "levels/nudge": levels(catalogOperators.nudge, nudgeLevels, {}),
  "levels/divided": levels(catalogOperators.dividedLinks, dividedLevels, {}),
};

describe.each(Object.entries(OPERATORS))("the invariants of %s", (name, { strategy, fixed, output, check }) => {
  const seed = seedOf(`physical-operators/${name}`);
  const options = randomOptions(strategy.schema, fixed);

  it("keeps the ends of each edge, and no route goes through a box", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(randomBoard, options, (graph, o) => {
        expect(checkOptions(strategy, o)).toEqual([]);
        check(graph, output(graph, o), o);
      }),
      { seed, numRuns: 25 },
    );
  });

  it("gives the same bytes for the same input and for each order of the edges, and does not change the input", { timeout: 60_000 }, () => {
    fc.assert(
      fc.property(randomBoard, options, fc.integer(), (graph, o, turn) => {
        const before = JSON.stringify(graph);
        const first = JSON.stringify(output(graph, o));
        expect(JSON.stringify(graph)).toBe(before);
        expect(JSON.stringify(output(JSON.parse(before) as Graph, { ...o }))).toBe(first);
        const k = graph.edges.length === 0 ? 0 : Math.abs(turn) % graph.edges.length;
        const mixed = [...graph.edges.slice(k), ...graph.edges.slice(0, k)].reverse();
        expect(JSON.stringify(output({ ...graph, edges: mixed }, o))).toBe(first);
      }),
      { seed: seed + 1, numRuns: 15 },
    );
  });
});

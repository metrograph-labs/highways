import { describe, expect, it } from "vitest";
import { checkProperties } from "./bench/properties.ts";
import type { Edge, Graph, Node, Port, Result, Router, Side } from "./model.ts";
import { rng } from "./fixtures.ts";
import { portfolioRouter } from "./portfolio/router.ts";
import { cornersRouter } from "./routers/corners.ts";
import { sectionsRouter } from "./routers/sections.ts";
import { sharedRouter } from "./routers/shared.ts";
import { trunksRouter } from "./routers/trunks.ts";
import { laneRoutes, runKey } from "./segments.ts";

/** The width of a lane in the joint bench of packing and routing. A channel of two lanes is half of the least gap. */
const LANE_WIDTH = 7.5;

const GAPS = [10, 15, 20];
const SEEDS = [1, 2, 3];

const ROUTERS: readonly Router[] = [
  cornersRouter({ name: "corners" }),
  trunksRouter({ name: "trunks", rule: "collection" }),
  sharedRouter({ name: "shared" }),
  sectionsRouter({ name: "sections" }),
  { ...portfolioRouter(), name: "portfolio" },
];

/** The routers that give shared ways, so their lanes move from the way. */
const SHARES: ReadonlySet<string> = new Set(["shared", "sections"]);

/** This function packs thin boxes (1.3 to 4 units thick) and a few cards on shelves, with one gap between all of them. */
function slivers(seed: number, gap: number, fixed: boolean): Graph {
  const random = rng(seed);
  const between = (a: number, b: number): number => a + (b - a) * random();
  const nodes: Node[] = [];
  let [x, y, shelf] = [0, 0, 0];
  for (let i = 0; i < 48; i++) {
    const thin = between(1.3, 4);
    const long = between(60, 220);
    const [w, h] = i % 6 === 5 ? [between(60, 120), between(30, 60)] : i % 2 ? [long, thin] : [thin, long / 2];
    if (x > 0 && x + w > 700) [x, y, shelf] = [0, y + shelf + gap, 0];
    const side = (["north", "east", "south", "west"] as const satisfies readonly Side[])[Math.floor(4 * random())]!;
    const ports: Port[] = [{ id: "in", side, along: random() }, { id: "out", side, along: random() }];
    nodes.push({ id: `n${i}`, box: { x, y, w, h }, ...(fixed ? { ports } : {}) });
    x += w + gap;
    shelf = Math.max(shelf, h);
  }
  const edges: Edge[] = [];
  for (let i = 0; i < 90; i++) {
    const s = Math.floor(random() * nodes.length);
    const t = (s + 1 + Math.floor(random() * (nodes.length - 1))) % nodes.length;
    edges.push({ id: `e${i}`, source: { node: `n${s}`, ...(fixed ? { port: "out" } : {}) }, target: { node: `n${t}`, ...(fixed ? { port: "in" } : {}) } });
  }
  return { nodes, edges };
}

/** This function gives the count of the lanes that go through a box, less the lanes with the mark `outOfRoom`. */
function lanesThrough(graph: Graph, result: Result): number {
  const lanes = laneRoutes(result, new Set([...(result.runs ?? []), ...(result.bundles ?? [])].map((r) => runKey(r.edges))), LANE_WIDTH).filter((r) => !r.outOfRoom);
  return checkProperties(graph, { routes: lanes }).filter((v) => v.rule === "no-pass-through").length;
}

/** This function takes the free room from each shared way, so the lanes take their full width. */
function withoutRoom(result: Result): Result {
  return { ...result, runs: (result.runs ?? []).map(({ room: _room, ...run }) => run), bundles: (result.bundles ?? []).map(({ room: _room, ...bundle }) => bundle) };
}

describe("the routes and the lanes beside thin boxes", () => {
  for (const fixed of [false, true])
    for (const router of ROUTERS)
      it(`${router.name}: no route and no lane goes through a box, with ${fixed ? "fixed" : "free"} plugs`, { timeout: 60_000 }, () => {
        let control = 0;
        for (const gap of GAPS)
          for (const seed of SEEDS) {
            const graph = slivers(seed, gap, fixed);
            const result = router.route(graph);
            const where = `gap ${gap}, seed ${seed}`;
            expect(checkProperties(graph, result).filter((v) => v.rule === "no-pass-through"), where).toEqual([]);
            expect(lanesThrough(graph, result), where).toBe(0);
            control += lanesThrough(graph, withoutRoom(result));
          }
        // The control shows that the check sees a lane in a thin box: without the free room, the lanes at full width cut the boxes.
        if (SHARES.has(router.name)) expect(control).toBeGreaterThan(100);
        else expect(control).toBe(0);
      });
});

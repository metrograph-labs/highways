/**
 * This script writes the record `outer-hook/1`: the outer routes that leave a plug and come back, by the cause.
 * The boards are the families of the registry at their defaults, with 3 seeds each. The gate `outer-hook.test.ts` makes the record again and compares it with the file.
 * The hook of a route is the class `spike` of the independent check (`src/bench/measures/through-check.ts`), not the test that the router uses.
 *
 * The causes, with the first that holds:
 * - `fixed`: the graph fixes the plug of a hooked end, so no router can turn it.
 * - `close`: the two plugs face each other on parallel walls, with less than two margins between the walls. Each first step goes past the other.
 * - `shared-way`: the route of `corners` on the same edge has no hook, so the way of the bundle starts on another side of the box.
 * - `blocked`: a box closes the front of the plug, so the shortest way goes back around the own box.
 *
 * The argument is the out file.
 */
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spikeEnds } from "../src/bench/measures/through-check.ts";
import { HIGHWAYS_FAMILIES, highwaysRegistry } from "../src/families/index.ts";
import { center, polylineLength } from "../src/geom.ts";
import { fixedPortPoint, nodeIndex, outerGraph, type Edge, type End, type Graph, type Node } from "../src/model.ts";
import { placePlug } from "../src/plugs.ts";
import { cornersRouter, ROUTERS } from "../src/routers/index.ts";

/** The command that writes the record again, from the repository root. */
export const REGENERATE = "node packages/core/scripts/outer-hook.ts docs/research/outer-hook.json";
/** The causes of a hook, in the order of the test. */
export const HOOK_CAUSES = ["fixed", "close", "shared-way", "blocked"] as const;
/** The cause of a hook. */
export type HookCause = (typeof HOOK_CAUSES)[number];
/** The routers of the record. `corners` with `turnHooks` is the last row. */
export const HOOK_ROUTERS = ["corners", "trunks", "shared", "sections", "sections-tree"];
/** The margin of each router of the record. */
const MARGIN = 5;

/** The counts of one router. */
export interface HookRow {
  readonly router: string;
  routes: number;
  hooks: number;
  readonly causes: Record<HookCause, number>;
  /** The hooked routes by family. */
  readonly families: Record<string, number>;
}

/** This function tells if the graph fixes the plug of an end. */
function fixes(node: Node, end: End): boolean {
  return fixedPortPoint(node, end) !== undefined || node.ports?.some((p) => p.id === end.port && p.side !== undefined) === true;
}

/** This function gives the cause of the hook of an edge. The flag `alone` tells that the route of `corners` has the hook too. */
export function hookCause(s: Node, t: Node, edge: Edge, alone: boolean): HookCause {
  if (fixes(s, edge.source) || fixes(t, edge.target)) return "fixed";
  if (!alone) return "shared-way";
  const [ps, pt] = [placePlug(s, edge.source, center(t.box)), placePlug(t, edge.target, center(s.box))];
  const facing = ps.normal.x === -pt.normal.x && ps.normal.y === -pt.normal.y;
  const gap = (pt.point.x - ps.point.x) * ps.normal.x + (pt.point.y - ps.point.y) * ps.normal.y;
  return facing && gap < 2 * MARGIN ? "close" : "blocked";
}

const blank = (router: string): HookRow => ({ router, routes: 0, hooks: 0, causes: { fixed: 0, close: 0, "shared-way": 0, blocked: 0 }, families: {} });

/** This function gives the record `outer-hook/1` over `seeds` seeds of each family. It reads no time, so two runs give the same record. */
export function hookRecord(seeds = 3) {
  const registry = highwaysRegistry();
  const turned = cornersRouter({ name: "corners+turnHooks", turnHooks: true });
  const routers = [...HOOK_ROUTERS.map((name) => ROUTERS.find((r) => r.name === name)!), turned];
  const rows = routers.map((r) => blank(r.name));
  const length = { before: 0, after: 0 };
  for (const family of HIGHWAYS_FAMILIES)
    for (let seed = 0; seed < seeds; seed++) {
      const board: Graph = registry.generate(family.name, seed).graph;
      const graph = outerGraph(board);
      const byId = nodeIndex(graph);
      const edges = new Map(graph.edges.map((e) => [e.id, e] as const));
      const alone = new Map<string, number>();
      routers.forEach((router, i) => {
        const row = rows[i]!;
        for (const route of router.route(board).routes) {
          if (route.frame !== undefined) continue;
          row.routes++;
          const hooked = spikeEnds(route.points) > 0;
          const own = polylineLength(route.points);
          if (i === 0 && hooked) alone.set(route.edge, own);
          if (router === turned && alone.has(route.edge)) {
            length.before += alone.get(route.edge)!;
            length.after += own;
          }
          if (!hooked) continue;
          const edge = edges.get(route.edge)!;
          row.hooks++;
          row.causes[hookCause(byId.get(edge.source.node)!, byId.get(edge.target.node)!, edge, alone.has(route.edge))]++;
          row.families[family.name] = (row.families[family.name] ?? 0) + 1;
        }
      });
    }
  const round = (v: number): number => Math.round(v * 1000) / 1000;
  return {
    schema: "outer-hook/1",
    seeds,
    boards: HIGHWAYS_FAMILIES.length * seeds,
    margin: MARGIN,
    rows,
    /** The summed length of the hooked routes of `corners`, before and after the turn. */
    turnedLength: { before: round(length.before), after: round(length.after) },
  };
}

if (realpathSync(process.argv[1] ?? ".") === realpathSync(fileURLToPath(import.meta.url))) {
  const out = resolve(process.argv[2] ?? "out/outer-hook.json");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(hookRecord(), null, 2)}\n`);
}

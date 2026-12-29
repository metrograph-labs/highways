// The narrow gaps between two parallel legs of two routes, for `shared` and the routers that open gaps.
// A gap is narrow below 4 units. It has room when one of its two legs is inside its route and can move out by the missing distance with no box nearer than 2 units.
// The keep rule of RULE-009 asks that each channel with room has each gap at its least value. No measure of the screen reads that.
// Start: `node scripts/leg-gaps.ts [--set screen-v1]`. The numbers come from the boards only, so a run on each computer gives the same text.
import { parseArgs } from "node:util";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { SCREEN_SETS, screenInputs } from "../src/bench/screen/index.ts";
import { dist, segmentBoxDistance, type Point } from "../src/geom.ts";
import { Grid } from "../src/grid.ts";
import type { Graph, Result } from "../src/model.ts";
import { nudgeStrategy } from "../src/routers/nudge/index.ts";
import { sharedRouter } from "../src/routers/shared.ts";
import { byCollection } from "../src/routers/trunks.ts";
import * as solvers from "./screens/rule-solvers.ts";

/** The gap below which two parallel legs are narrow, in units of the board. It is the gap that `route.clearance.tight` uses for a box. */
export const NARROW = 4;

/** A leg shorter than this value has no gap. */
const SHORT = 8;

/** The largest sine of the angle between two parallel legs. */
const PARALLEL = 0.02;

/** The gap to a box that a moved leg keeps. */
const BOX_GAP = 2;

/** The narrow gaps of one board. */
export interface LegGaps {
  /** The pairs of parallel legs with a gap below `NARROW`. */
  readonly narrow: number;
  /** The pairs of `narrow` with room for the missing distance. */
  readonly room: number;
}

interface Leg {
  readonly a: Point;
  readonly b: Point;
  readonly route: number;
  /** The two ends of the leg are inside its route. */
  readonly inner: boolean;
}

/** This function gives each drawn leg one time. Two routes that share a leg have it one time. */
function legsOf({ routes }: Pick<Result, "routes">): Leg[] {
  const legs = new Map<string, Leg>();
  routes.forEach(({ points }, route) =>
    points.slice(1).forEach((b, k) => {
      const a = points[k]!;
      const key = [`${a.x},${a.y}`, `${b.x},${b.y}`].sort().join(" ");
      if (!legs.has(key) && dist(a, b) >= SHORT) legs.set(key, { a, b, route, inner: k > 0 && k + 2 < points.length });
    }),
  );
  return [...legs.values()];
}

/** This function counts the narrow gaps between the parallel legs of two routes. */
export function legGaps(graph: Graph, result: Pick<Result, "routes">): LegGaps {
  const legs = legsOf(result);
  const grid = new Grid<number>(64);
  legs.forEach(({ a, b }, i) => grid.addSegment(i, a, b));
  let narrow = 0;
  let room = 0;
  legs.forEach((s, i) => {
    const len = dist(s.a, s.b);
    const u = { x: (s.b.x - s.a.x) / len, y: (s.b.y - s.a.y) / len };
    const along = (p: Point): number => (p.x - s.a.x) * u.x + (p.y - s.a.y) * u.y;
    const across = (p: Point): number => (p.y - s.a.y) * u.x - (p.x - s.a.x) * u.y;
    const seen = new Set<number>();
    grid.querySegment(s.a, s.b, NARROW, (j) => {
      if (j <= i || seen.has(j)) return;
      seen.add(j);
      const t = legs[j]!;
      if (t.route === s.route) return;
      if (Math.abs(across(t.b) - across(t.a)) > PARALLEL * dist(t.a, t.b)) return;
      if (Math.min(len, Math.max(along(t.a), along(t.b))) - Math.max(0, Math.min(along(t.a), along(t.b))) < SHORT) return;
      const gap = (across(t.a) + across(t.b)) / 2;
      if (Math.abs(gap) < 1e-3 || Math.abs(gap) >= NARROW) return;
      narrow++;
      const missing = NARROW - Math.abs(gap);
      const clear = (leg: Leg, side: number): boolean => {
        const move = (p: Point): Point => ({ x: p.x - u.y * side * missing, y: p.y + u.x * side * missing });
        return leg.inner && graph.nodes.every(({ box }) => segmentBoxDistance(move(leg.a), move(leg.b), box) >= Math.min(BOX_GAP, segmentBoxDistance(leg.a, leg.b, box)));
      };
      if (clear(s, gap > 0 ? -1 : 1) || clear(t, gap > 0 ? 1 : -1)) room++;
    });
  });
  return { narrow, room };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { set: { type: "string", default: "screen-v1" } } });
  const set = SCREEN_SETS[values.set as keyof typeof SCREEN_SETS];
  if (set === undefined) throw new Error(`There is no screen set ${values.set}.`);
  const shared = sharedRouter({ name: "shared", rule: byCollection });
  const rows: Record<string, (graph: Graph) => Result> = {
    shared: (graph) => shared.route(graph),
    ...Object.fromEntries([nudgeStrategy, ...Object.values(solvers)].map((s) => [s.name, (graph: Graph): Result => s.run(graph, s.defaults as never)])),
  };
  const sums = new Map(Object.keys(rows).map((name) => [name, { narrow: 0, room: 0 }]));
  for (const input of screenInputs(set)) {
    const graph = inputGraph(input);
    for (const [name, route] of Object.entries(rows)) {
      const { narrow, room } = legGaps(graph, route(graph));
      const sum = sums.get(name)!;
      sum.narrow += narrow;
      sum.room += room;
    }
  }
  console.log(`| router on \`${values.set}\` | gaps below ${NARROW} | with room |\n|---|---:|---:|`);
  for (const [name, { narrow, room }] of sums) console.log(`| \`${name}\` | ${narrow} | ${room} |`);
}

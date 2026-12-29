// The bends that a rewrite rule can remove from the routes of `shared` (RULE-034): `node scripts/spare-bends.ts [--set screen-v1]`.
// A bend is spare when the straight line between its two neighbours has no new crossing and comes no nearer to a box than the two legs of the bend.
// The keep rule of RULE-034 asks for 10% fewer bends and turn backs. The numbers come from the boards only, so a run on each computer gives the same text.
import { parseArgs } from "node:util";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { SCREEN_SETS, screenInputs } from "../src/bench/screen/index.ts";
import { segmentBoxDistance, segmentsCross, type Point } from "../src/geom.ts";
import { Grid } from "../src/grid.ts";
import { outerGraph, type Graph, type Result } from "../src/model.ts";
import { sharedRouter } from "../src/routers/shared.ts";
import { byCollection } from "../src/routers/trunks.ts";

/** The gap to a box that is enough, in units of the board. A bend with this gap or more on its new line is spare. */
const ENOUGH = 4;

/** The bends of one board, counted for each route. */
export interface SpareBends {
  readonly bends: number;
  /** The bends that are not next to an end of a route. A rewrite keeps the stub at a plug. */
  readonly inner: number;
  /** The bends of `inner` that a rewrite can remove. */
  readonly spare: number;
}

/** One place of the drawing, with the two neighbours of the routes that bend there. */
interface Place {
  readonly p: Point;
  readonly before: Point;
  readonly after: Point;
  routes: number;
  /** Two routes leave the place on different ways, or the place is next to a plug. */
  fixed: boolean;
}

const keyOf = (p: Point): string => `${p.x},${p.y}`;
const pairOf = (a: Point, b: Point): string => [keyOf(a), keyOf(b)].sort().join(" ");

/** This function counts the bends of a drawing, and the bends that a rewrite can remove. The routes that share a bend lose it together. */
export function spareBends(graph: Graph, { routes }: Pick<Result, "routes">): SpareBends {
  const boxes = outerGraph(graph).nodes.map((n) => n.box);
  const legs = new Map<string, readonly [Point, Point]>();
  const places = new Map<string, Place>();
  let bends = 0;
  let inner = 0;
  for (const { points } of routes) {
    points.slice(1).forEach((b, k) => legs.set(pairOf(points[k]!, b), [points[k]!, b]));
    const last = points.length - 1;
    points.forEach((p, k) => {
      const stub = k <= 1 || k >= last - 1;
      if (k > 0 && k < last) bends++;
      if (!stub) inner++;
      const before = points[k - 1] ?? p;
      const after = points[k + 1] ?? p;
      const place = places.get(keyOf(p));
      if (place === undefined) places.set(keyOf(p), { p, before, after, routes: 1, fixed: stub });
      else {
        place.routes++;
        place.fixed ||= stub || pairOf(before, after) !== pairOf(place.before, place.after);
      }
    });
  }
  const all = [...legs.values()];
  const grid = new Grid<number>(64);
  all.forEach(([a, b], i) => grid.addSegment(i, a, b));
  const crossings = (a: Point, b: Point): number => {
    const found = new Set<number>();
    grid.querySegment(a, b, 1, (i) => {
      const [c, d] = all[i]!;
      if ([c, d].every((q) => keyOf(q) !== keyOf(a) && keyOf(q) !== keyOf(b)) && segmentsCross(a, b, c, d)) found.add(i);
    });
    return found.size;
  };
  let spare = 0;
  for (const { p, before, after, routes: count, fixed } of places.values()) {
    if (fixed) continue;
    const clear = boxes.every((box) => segmentBoxDistance(before, after, box) >= Math.min(ENOUGH, segmentBoxDistance(before, p, box), segmentBoxDistance(p, after, box)));
    if (clear && crossings(before, after) <= crossings(before, p) + crossings(p, after)) spare += count;
  }
  return { bends, inner, spare };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { set: { type: "string", default: "screen-v1" } } });
  const set = SCREEN_SETS[values.set as keyof typeof SCREEN_SETS];
  if (set === undefined) throw new Error(`There is no screen set ${values.set}.`);
  const shared = sharedRouter({ name: "shared", rule: byCollection });
  const sum = { bends: 0, inner: 0, spare: 0 };
  for (const input of screenInputs(set)) {
    const graph = inputGraph(input);
    const read = spareBends(graph, shared.route(graph));
    sum.bends += read.bends;
    sum.inner += read.inner;
    sum.spare += read.spare;
  }
  console.log(`On \`${values.set}\`, ${sum.spare} of ${sum.bends} bends of \`shared\` are spare (${((100 * sum.spare) / sum.bends).toFixed(2)}%). ${sum.inner} bends are not next to an end.`);
}

import { grow } from "@mark1russell7/layout-contract";
import { checkSides, withBoxMargins } from "../../box-margins.ts";
import { center, type Box, type Point } from "../../geom.ts";
import { framesOf, nodeIndex, type Graph, type Node, type Result, type Router } from "../../model.ts";
import { defineStrategy, type Strategy } from "../../strategies/model.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { markBoard } from "../../through.ts";
import { edgeWays } from "../edge-ways.ts";
import { middleGraph } from "../elbow/index.ts";
import { elbowWay } from "../elbow/routes.ts";
import { aroundWay, cover, STEP_X, STEP_Y, type AroundToll } from "./routes.ts";

/** The options of the router `around`. */
export interface AroundOptions {
  /** The distance that a way keeps from each box. */
  readonly margin: number;
  /** The cost of one bend, as a length. */
  readonly bendCost: number;
  /** The number of boxes that the search of one edge reads: the boxes nearest to the middle between its two ends. The value `Infinity` reads each box. */
  readonly nearest: number;
  /** The extra cost of a length in the orbit of another box, as a factor of that length. The value 0 ignores the orbits. */
  readonly orbitCost: number;
}

/** The default options of the router `around`. */
export const AROUND_DEFAULTS: Readonly<AroundOptions> = Object.freeze({ margin: 10, bendCost: 40, nearest: 32, orbitCost: 4 });

/** The size limit of this router. Each edge has its own search, and the search of an edge reads `nearest` boxes. */
const MAX_NODES = 2_000;

/** This function gives the box with its orbit, or `undefined` for a box with no orbit above 0. A bad orbit throws a `RangeError`. */
function orbitBox(node: Node): Box | undefined {
  const { box, orbit } = node;
  if (orbit === undefined) return undefined;
  checkSides(node, "orbit");
  const { x, y, w, h } = grow(box, orbit);
  return w > box.w || h > box.h ? { x, y, w, h } : undefined;
}

/** This function gives the toll of the orbits. A step in an orbit costs its length `cost` times more. Two orbits on one step cost two times. */
function orbitToll(orbits: readonly Box[], cost: number): AroundToll {
  return {
    lines: orbits,
    on: (grid) => {
      const held = [new Uint16Array(grid.xs.length * grid.ys.length), new Uint16Array(grid.xs.length * grid.ys.length)] as const;
      for (const b of orbits)
        cover(grid, b, (k, parts) => {
          if (parts & STEP_X) held[0][k]!++;
          if (parts & STEP_Y) held[1][k]!++;
        });
      return (k, axis) => cost * held[axis][k]!;
    },
  };
}

/** One box of the board, with its orbit and the ids of the frames that hold it. */
interface Placed {
  readonly node: Node;
  readonly middle: Point;
  readonly orbit: Box | undefined;
  readonly frames: readonly string[];
}

/**
 * This function makes the router `around`: horizontal and vertical segments that go around the other boxes, with few bends.
 *
 * - Each edge has its own search, so two edges can share a line. An edge with no way gets its elbow (`elbowRouter`).
 * - The option `margin` is one fixed step. A gap below two times `margin` is closed, so an edge that has only such gaps gets its elbow.
 * - A search reads only the `nearest` boxes. The way can go through a box that it does not read, and the route then has the field `through`.
 * - The box of an end, its frames and the boxes in it do not close the way.
 * - The orbit of another box is a cost and not a rule (`Node.orbit`): a way enters it when each way around costs more. A graph with no orbit gets the same routes as before the orbits.
 */
export function aroundRouter(options: Partial<AroundOptions> = {}): Router {
  const o: AroundOptions = { ...AROUND_DEFAULTS, ...options };
  return withBoxMargins({
    name: "around",
    maxNodes: MAX_NODES,
    route(input: Graph): Result {
      const graph = middleGraph(input);
      const byId = nodeIndex(graph);
      const board = graph.nodes.map((node): Placed => ({ node, middle: center(node.box), orbit: o.orbitCost > 0 ? orbitBox(node) : undefined, frames: framesOf(byId, node.id) }));
      const { routes } = edgeWays(graph, (source, target, s, t) => {
        const own = new Set([s.id, t.id, ...framesOf(byId, s.id), ...framesOf(byId, t.id)]);
        let others = board.filter((p) => !own.has(p.node.id) && !p.frames.includes(s.id) && !p.frames.includes(t.id));
        if (others.length > o.nearest) {
          const [a, b] = [center(s.box), center(t.box)];
          // The order needs only the squared distance.
          const far = (p: Placed): number => (p.middle.x - (a.x + b.x) / 2) ** 2 + (p.middle.y - (a.y + b.y) / 2) ** 2;
          others = others
            .map((p) => ({ p, d: far(p) }))
            .sort((p, q) => p.d - q.d)
            .slice(0, o.nearest)
            .map((x) => x.p);
        }
        const orbits = others.flatMap((p) => p.orbit ?? []);
        const boxes = others.map((p) => p.node.box);
        return aroundWay(source, target, boxes, o, orbits.length > 0 ? orbitToll(orbits, o.orbitCost) : undefined) ?? elbowWay(source, target);
      });
      return { routes: markBoard(graph, [...routes]) };
    },
  });
}

/** The schema of the options of the router `around`. */
export const AROUND_SCHEMA: OptionSchema<AroundOptions> = {
  margin: { type: "number", min: 0, max: 40, step: 1, default: 10, describe: "The distance that a way keeps from each box." },
  bendCost: { type: "number", min: 0, max: 400, step: 10, default: 40, describe: "The cost of one bend, as a length." },
  nearest: { type: "integer", min: 1, max: 256, step: 1, default: 32, describe: "The number of the nearest boxes that the search of one edge reads." },
  orbitCost: { type: "number", min: 0, max: 32, step: 1, default: 4, describe: "The extra cost of a length in the orbit of another box, as a factor of the length. The value 0 ignores the orbits." },
};

/** The strategy of the router `around`. It is opt-in: no default uses it. */
export const aroundStrategy: Strategy<"router", AroundOptions> = defineStrategy({
  step: "router",
  name: "around",
  describe: "Horizontal and vertical segments that go around the other boxes with few bends. A way keeps out of the orbit of a box when the way around costs less.",
  defaults: { ...AROUND_DEFAULTS },
  schema: AROUND_SCHEMA,
  maxNodes: MAX_NODES,
  run: (graph: Graph, options: Readonly<AroundOptions>): Result => aroundRouter(options).route(graph),
});

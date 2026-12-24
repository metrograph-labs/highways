import type { Box } from "./geom.ts";
import type { Edge, Graph, Node, Result, Router, RouterSession } from "./model.ts";
import { plainSession, routerSession } from "./session.ts";

/** The default step of the grid of `withBoardGrid`, in units of the board. It is a power of 2, so each whole number is on the grid. */
export const BOARD_GRID: number = 2 ** -20;

/** This function throws a `RangeError` for a step that is not a positive power of 2. On such a grid, a sum of two places has no rounding. */
function checkStep(step: number): void {
  if (!(step > 0) || !Number.isFinite(step) || !Number.isInteger(Math.log2(step))) throw new RangeError(`The step of the grid is ${String(step)}. It must be a positive power of 2, for example 2 ** -20.`);
}

/** This function puts each side of a box on the grid. Two sides at one place stay at one place. */
function boxOnGrid(box: Box, step: number): Box {
  const on = (v: number): number => Math.round(v / step) * step;
  const [x, y] = [on(box.x), on(box.y)];
  return { x, y, w: on(box.x + box.w) - x, h: on(box.y + box.h) - y };
}

/** This function puts the box of a node on the grid. A node with a true shape keeps the size of its box, because the shape lies in the box. */
function nodeOnGrid(node: Node, step: number): Node {
  const snapped = boxOnGrid(node.box, step);
  const box = node.shape === undefined ? snapped : { ...snapped, w: node.box.w, h: node.box.h };
  const same = box.x === node.box.x && box.y === node.box.y && box.w === node.box.w && box.h === node.box.h;
  return same ? node : { ...node, box };
}

const nodesOnGrid = (nodes: readonly Node[], step: number): readonly Node[] => {
  const out = nodes.map((n) => nodeOnGrid(n, step));
  return out.every((n, i) => n === nodes[i]) ? nodes : out;
};

/**
 * This function puts each side of each box of a graph on a grid. A side moves by half a step at most.
 * A graph that is on the grid comes back as the same object. The function throws a `RangeError` for a step that is not a positive power of 2.
 */
export function boardOnGrid(graph: Graph, step: number = BOARD_GRID): Graph {
  checkStep(step);
  const nodes = nodesOnGrid(graph.nodes, step);
  return nodes === graph.nodes ? graph : { ...graph, nodes };
}

/**
 * This function gives a router that reads each board on a grid (`boardOnGrid`). It is for a board whose places come from a calculation.
 *
 * Two costs of a board can be equal, for example the ways on the two sides of a box.
 * Then the rounding of the places picks the route.
 * Thus a shift of the whole board by 1e-12 moves some routes. With the grid, the shifted board is the same board, so no route moves.
 *
 * - A board with whole numbers is on the grid, so its result keeps its bytes.
 * - On another board, an end of a route is at most half a step from its box. A tie can go to its other side there.
 * - A place in the middle between two lines of the grid can still go to each of the two lines.
 */
export function withBoardGrid(router: Router, step: number = BOARD_GRID): Router {
  checkStep(step);
  const out: Router = { ...router, route: (graph): Result => router.route(boardOnGrid(graph, step)) };
  if (router.session === undefined) return out;
  return {
    ...out,
    session(this: Router | undefined, graph: Graph): RouterSession {
      if (this !== undefined && this.route !== out.route) return plainSession(this, graph);
      const inner = routerSession(router, boardOnGrid(graph, step));
      return {
        route: (edges: readonly Edge[]): Result => inner.route(edges),
        update: (nodes: readonly Node[]): void => inner.update(nodesOnGrid(nodes, step)),
        dispose: (): void => inner.dispose(),
      };
    },
  };
}

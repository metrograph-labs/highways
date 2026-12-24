/**
 * The record `graph-shift/2`: why a route of `corners` moves when the whole board moves by approximately 1e-12.
 * A shift of a board carries no meaning, so each route that moves reads a bit of the input that carries no meaning.
 * For each route that moves, the module compares the two runs step by step. It takes the first step that differs:
 *
 * - `plug-side`: a plug is on a different side of its box. The rule of the side compares `|dx|` with `|dy|` between the centers of the two boxes.
 * - `corner`: one run has a corner that the other run does not have. The test of a corner compares its distance to a box with a margin.
 * - `sight`: the two graphs have different links, and one link is clear in one run and blocked in the other run.
 * - `nearest`: the two graphs have different links that are clear in both runs. The rule of the `k` nearest corners compares two distances.
 * - `start`: the graphs are equal, and an end of the route sees different nearest corners.
 * - `search`: the graphs and the starts are equal, and the search takes a different path.
 * - `inner`: the route is inside a frame, so the graph of the frame gives it and not the graph of the board. The row holds the difference of the two lengths.
 * - `after`: the path of the search is the same, and a later step moves the route.
 * - `join`: two runs have different links, and no list of nearest corners holds the link.
 *
 * Each row holds the gap of the comparison: the difference of its two sides, in units of length. A gap near 1e-12 is a tie that rounding decides.
 */
import { BOARD_GRID, withBoardGrid } from "../src/board-grid.ts";
import { HIGHWAYS_FAMILIES, highwaysRegistry } from "../src/families/index.ts";
import { center, dist, type Point } from "../src/geom.ts";
import { edgePlugs } from "../src/highways/stretches.ts";
import { resolvePorts, splitFrames, type Edge, type Graph, type Node, type Router } from "../src/model.ts";
import { ROUTERS } from "../src/routers/index.ts";
import { seamsRouter } from "../src/routers/seams/index.ts";
import { WayFinder } from "../src/ways.ts";

/** The command that writes the record. */
export const REGENERATE = "node packages/core/scripts/graph-shift.ts packages/core/scripts/data/graph-shift/record.json";
/** The seeds of each family. */
export const SEEDS = 3;
/** A route moves when a point moves more than this distance. */
export const MOVED = 1e-5;
/** The shifts of the board. */
export const VECTORS: readonly (readonly [number, number])[] = [
  [1e-12, 0],
  [0, 1e-12],
  [1e-12, 1e-12],
  [-1e-12, 3e-13],
  [7e-13, -9e-13],
];
/** The routers of the second arm. Each of them makes ways around the boxes. */
export const GRID_ROUTERS: readonly Router[] = [...ROUTERS.filter((r) => ["corners", "trunks", "shared", "shared-all", "sections", "sections-tree"].includes(r.name)), seamsRouter({ name: "seams" })];
/** The families that the test reads again. */
export const SLICE = { families: ["escape", "lattice-x", "nested", "pipeline"], seeds: 2 } as const;
/** The count of nearest corners of each corner in the graph of `corners`, and the pad of its sight. */
const K = 8;
const PAD = 2.5;

/** The step that differs first. */
export type ShiftCause = "plug-side" | "corner" | "sight" | "nearest" | "start" | "search" | "inner" | "after" | "join";

/** One route that moves under one shift. */
export interface ShiftMove {
  readonly family: string;
  readonly seed: number;
  readonly vector: number;
  readonly edge: string;
  readonly cause: ShiftCause;
  /** The gap of the comparison that decides, or `null` when the read finds no such comparison. */
  readonly gap: number | null;
}

interface Run {
  readonly ways: WayFinder;
  readonly nodes: readonly Node[];
  readonly byId: ReadonlyMap<string, Node>;
  readonly plugs: ReadonlyMap<string, ReturnType<typeof edgePlugs>[number]>;
}

const router = ROUTERS.find((r) => r.name === "corners")!;
const at = (a: Point, b: Point): boolean => Math.abs(a.x - b.x) <= MOVED && Math.abs(a.y - b.y) <= MOVED;
const same = (p: readonly Point[], q: readonly Point[]): boolean => p.length === q.length && p.every((v, i) => at(v, q[i]!));
const lengthOf = (p: readonly Point[]): number => p.reduce((sum, v, i) => (i === 0 ? 0 : sum + dist(p[i - 1]!, v)), 0);

/** This function moves each box of a board by one vector. */
export function shiftBoard(board: Graph, [dx, dy]: readonly [number, number]): Graph {
  return { ...board, nodes: board.nodes.map((n) => ({ ...n, box: { ...n.box, x: n.box.x + dx, y: n.box.y + dy } })) };
}

function runOf(board: Graph): Run {
  const { graph } = splitFrames(resolvePorts(board));
  return { ways: new WayFinder(graph.nodes), nodes: graph.nodes, byId: new Map(graph.nodes.map((n) => [n.id, n])), plugs: new Map(edgePlugs(graph).map((e) => [e.edge.id, e])) };
}

const linesOf = (board: Graph, by: Router = router): Map<string, readonly Point[]> => new Map(by.route(board).routes.map((r) => [r.edge, r.points]));

/** This function gives the gap of a corner that one run has. The gap is the least difference of its distance to a box and a margin of the graph. */
function cornerGap(run: Run, p: Point): number {
  let gap = Infinity;
  for (const { box: b } of run.nodes) {
    const d = Math.max(b.x - p.x, p.x - b.x - b.w, b.y - p.y, p.y - b.y - b.h);
    for (const margin of [PAD, 2 * PAD, 0]) gap = Math.min(gap, Math.abs(d - margin));
  }
  return gap;
}

/** This function compares the lists of nearest corners from the end `i` in the two runs. Equal lists give `undefined`. */
function listGap(a: Run, b: Run, p: Point, q: Point, k: number, i: number): { cause: "sight" | "nearest"; gap: number } | undefined {
  const [ga, gb] = [a.ways.corners, b.ways.corners];
  const la = ga.nearestVisible(p, k, i);
  const lb = gb.nearestVisible(q, k, i);
  const lost = la.filter((j) => !lb.includes(j));
  const got = lb.filter((j) => !la.includes(j));
  if (lost.length + got.length === 0) return undefined;
  const clear = (r: Run, from: Point, j: number): boolean => r.ways.obstacles.hit(from, r.ways.corners.points[j]!, PAD) === undefined;
  if ([...lost, ...got].some((j) => clear(a, p, j) !== clear(b, q, j))) return { cause: "sight", gap: 0 };
  let gap = Infinity;
  for (const j of lost) for (const m of got) gap = Math.min(gap, Math.abs(dist(p, ga.points[j]!) - dist(p, ga.points[m]!)));
  return { cause: "nearest", gap };
}

/** This function gives the gap of the rule of the plug side. The rule compares `|dx|` with `|dy|` between the centers of the two boxes of an edge. */
function sideGap(run: Run, e: Edge): number {
  const [s, t] = [center(run.byId.get(e.source.node)!.box), center(run.byId.get(e.target.node)!.box)];
  return Math.abs(Math.abs(t.x - s.x) - Math.abs(t.y - s.y));
}

/** This function gives the first step that differs between two runs, for one route that moves. The value `lines` has the route in each run. */
function causeOf(a: Run, b: Run, edge: string, lines: readonly [readonly Point[], readonly Point[]]): Pick<ShiftMove, "cause" | "gap"> {
  const [ea, eb] = [a.plugs.get(edge), b.plugs.get(edge)];
  if (!ea || !eb) return { cause: "inner", gap: Math.abs(lengthOf(lines[0]) - lengthOf(lines[1])) };
  if (!ea.ps || !ea.pt || !eb.ps || !eb.pt) return { cause: "after", gap: null };
  if (!at(ea.ps.point, eb.ps.point) || !at(ea.pt.point, eb.pt.point)) return { cause: "plug-side", gap: sideGap(a, ea.edge) };
  const [ga, gb] = [a.ways.corners, b.ways.corners];
  if (!same(ga.points, gb.points)) {
    const only = (p: readonly Point[], q: readonly Point[]): Point[] => p.filter((v) => !q.some((w) => at(v, w)));
    const gaps = [...only(ga.points, gb.points).map((p) => cornerGap(a, p)), ...only(gb.points, ga.points).map((p) => cornerGap(b, p))];
    return { cause: "corner", gap: Math.min(...gaps) };
  }
  const [from, to] = [a.ways.out(ea.ps), a.ways.out(ea.pt)];
  const [from2, to2] = [b.ways.out(eb.ps), b.ways.out(eb.pt)];
  const pa = ga.path(from, to) ?? [];
  const pb = gb.path(from2, to2) ?? [];
  // The corners on the two paths come first, so the link is a link that the route uses when such a link differs.
  const differ = ga.points.map((_, i) => i).filter((i) => String(ga.neighbours(i)) !== String(gb.neighbours(i)));
  if (differ.length > 0) {
    const onPath = (i: number): boolean => [...pa, ...pb].some((p) => at(p, ga.points[i]!));
    for (const i of [...differ.filter(onPath), ...differ.filter((j) => !onPath(j))]) {
      const read = listGap(a, b, ga.points[i]!, gb.points[i]!, K, i);
      if (read) return read;
    }
    return { cause: "join", gap: null };
  }
  if (same(pa, pb)) return { cause: "after", gap: null };
  for (const [p, q] of [
    [from, from2],
    [to, to2],
  ] as const) {
    const read = listGap(a, b, p, q, 2 * K, -1);
    if (read) return read.cause === "sight" ? read : { cause: "start", gap: read.gap };
  }
  return { cause: "search", gap: Math.abs(lengthOf(pa) - lengthOf(pb)) };
}

/** This function gives each route that moves on the families, for each shift. */
export function shiftMoves(families: readonly string[] = HIGHWAYS_FAMILIES.map((f) => f.name), seeds: number = SEEDS): { boards: number; routes: number; moves: ShiftMove[] } {
  const registry = highwaysRegistry();
  const moves: ShiftMove[] = [];
  let routes = 0;
  for (const family of families) {
    for (let seed = 0; seed < seeds; seed++) {
      const board = registry.generate(family, seed).graph;
      const base = linesOf(board);
      routes += base.size;
      let a: Run | undefined;
      VECTORS.forEach((v, vector) => {
        const shifted = shiftBoard(board, v);
        const lines = linesOf(shifted);
        const moved = [...base].filter(([edge, points]) => !same(points, lines.get(edge) ?? []));
        if (moved.length === 0) return;
        a ??= runOf(board);
        const b = runOf(shifted);
        for (const [edge, points] of moved) moves.push({ family, seed, vector, edge, ...causeOf(a, b, edge, [points, lines.get(edge) ?? []]) });
      });
    }
  }
  return { boards: families.length * seeds, routes, moves };
}

/** The read of the second arm for one router: the grid step, and the counts of the routes that move or change. */
export interface SnapRead {
  readonly router: string;
  readonly step: number;
  readonly usual: number;
  readonly moves: number;
  readonly changed: number;
}

/** This function gives a board made smaller by 3 and moved, so that few of its coordinates are on the grid. */
function offGrid(board: Graph): Graph {
  return { ...board, nodes: board.nodes.map((n) => ({ ...n, box: { x: n.box.x / 3 + 0.1, y: n.box.y / 3 + 0.7, w: n.box.w / 3, h: n.box.h / 3 } })) };
}

/**
 * This function reads the second arm for one router: the router reads each board on the grid of `withBoardGrid`.
 * The value `moves` is the count of the routes that move under the shifts, and `usual` is this count with no grid.
 * The value `changed` is the count of the routes that the grid changes with no shift.
 * Each board of the families has whole numbers, so it is on the grid. With `off`, each board is made smaller by 3, and it moves off the grid.
 */
export function snapRead(by: Router, off: boolean, families: readonly string[] = HIGHWAYS_FAMILIES.map((f) => f.name), seeds: number = SEEDS): SnapRead {
  const registry = highwaysRegistry();
  const steady = withBoardGrid(by);
  const differ = (a: ReadonlyMap<string, readonly Point[]>, b: ReadonlyMap<string, readonly Point[]>): number => [...a].filter(([edge, points]) => !same(points, b.get(edge) ?? [])).length;
  let usual = 0;
  let moves = 0;
  let changed = 0;
  for (const family of families) {
    for (let seed = 0; seed < seeds; seed++) {
      const drawn = registry.generate(family, seed).graph;
      const board = off ? offGrid(drawn) : drawn;
      const plain = linesOf(board, by);
      const base = linesOf(board, steady);
      changed += differ(plain, base);
      for (const v of VECTORS) {
        const shifted = shiftBoard(board, v);
        usual += differ(plain, linesOf(shifted, by));
        moves += differ(base, linesOf(shifted, steady));
      }
    }
  }
  return { router: by.name, step: BOARD_GRID, usual, moves, changed };
}

/** This function gives the record of the moves: the counts by cause and by shift, the largest gap of each cause, and each move. */
export function shiftRecord(read: ReturnType<typeof shiftMoves>, snapped: readonly { readonly on: SnapRead; readonly off: SnapRead }[]) {
  const causes = [...new Set(read.moves.map((m) => m.cause))].sort();
  return {
    schema: "graph-shift/2",
    regenerate: REGENERATE,
    router: router.name,
    vectors: VECTORS,
    boards: read.boards,
    routes: read.routes,
    // The number of routes that move at least one time.
    routesMoved: new Set(read.moves.map((m) => `${m.family} ${m.seed} ${m.edge}`)).size,
    byVector: VECTORS.map((_, v) => read.moves.filter((m) => m.vector === v).length),
    causes: causes.map((cause) => {
      const rows = read.moves.filter((m) => m.cause === cause);
      const gaps = rows.flatMap((m) => (m.gap === null ? [] : [m.gap]));
      return { cause, moves: rows.length, boards: new Set(rows.map((m) => `${m.family} ${m.seed}`)).size, largestGap: gaps.length === 0 ? null : Math.max(...gaps) };
    }),
    snapped,
    moves: read.moves,
  };
}

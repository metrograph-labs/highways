// The boards and the rows of the study of the true shapes (`docs/research/SHAPES.md`): made-up packs of circles, and the read of `corners` with and without `trueShapes`.
import { rng } from "../src/fixtures.ts";
import { measureRouteFaults } from "../src/bench/links.ts";
import { measureQuality } from "../src/bench/quality.ts";
import type { Edge, Graph, Node, Result } from "../src/model.ts";
import { cornersRouter } from "../src/routers/corners.ts";
import { WORK } from "../src/work.ts";

/** The number of circles on one side of a pack. A pack has `SIDE` rows of `SIDE` circles. */
export const SIDE = 12;
/** The number of edges of a pack. */
const EDGES = 198;
/** The largest radius of a circle, in units of the board. */
const RADIUS = 30;

/** The packs of the study, by name. The value is the least gap between two circles of one row. In `tight`, the boxes of two rows overlap. */
export const PACKS: Readonly<Record<"loose" | "tight", number>> = Object.freeze({ loose: 24, tight: 6 });
export type PackName = keyof typeof PACKS;

/**
 * This function makes a pack of circles from a seed. Each second row has a shift of half a step, so the rows stand closer than the diameter.
 * An edge joins a circle to a circle at most 4 rows and 4 columns away. No two edges join the same circles.
 */
export function circlePack(name: PackName, seed: number): Graph {
  const random = rng(seed);
  const step = 2 * RADIUS + PACKS[name];
  const nodes: Node[] = [];
  for (let row = 0; row < SIDE; row++) {
    for (let col = 0; col < SIDE; col++) {
      const r = RADIUS * (0.8 + 0.2 * random());
      const cx = (col + (row % 2) / 2) * step;
      const cy = (row * step * Math.sqrt(3)) / 2;
      nodes.push({ id: `c${row * SIDE + col}`, box: { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }, shape: { kind: "circle", cx: r, cy: r, r } });
    }
  }
  return { nodes, edges: packEdges(random) };
}

/** This function draws the edges of a pack. The node of a row and a column has the id `c<row * SIDE + column>`. */
export function packEdges(random: () => number): Edge[] {
  const edges: Edge[] = [];
  const seen = new Set<string>();
  const near = (v: number): number => Math.max(0, Math.min(SIDE - 1, v + Math.floor(random() * 9) - 4));
  while (edges.length < EDGES) {
    const row = Math.floor(random() * SIDE);
    const col = Math.floor(random() * SIDE);
    const a = row * SIDE + col;
    const b = near(row) * SIDE + near(col);
    const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
    if (a === b || seen.has(key)) continue;
    seen.add(key);
    edges.push({ id: `e${edges.length}`, source: { node: `c${a}` }, target: { node: `c${b}` } });
  }
  return edges;
}

/** The read of one arm on one pack. */
export interface ShapeRead {
  readonly ink: number;
  readonly detour: number;
  readonly bends: number;
  readonly crossings: number;
  /** The count of `measureRouteFaults`, which reads the discs. */
  readonly through: number;
  /** The corners that the searches settled and the nodes that the sight tests looked at (`WORK`). */
  readonly corners: number;
  readonly sight: number;
}

/** One row of the study: a pack, its two arms and the routes that differ. */
export interface ShapeRow {
  readonly pack: PackName;
  readonly seed: number;
  readonly moved: number;
  readonly box: ShapeRead;
  readonly disc: ShapeRead;
}

/** This function routes a pack with one arm, and gives the read, the points of each route and the result itself. A caller that reads more of the routes takes the result, so it does not route the pack again. */
export function readArm(graph: Graph, trueShapes: boolean): { readonly read: ShapeRead; readonly points: string[]; readonly result: Result } {
  const before = { corner: WORK.corner, sight: WORK.sight };
  const result = cornersRouter({ name: "corners", trueShapes }).route(graph);
  const corners = WORK.corner - before.corner;
  const sight = WORK.sight - before.sight;
  const { ink, detour, bends, crossings } = measureQuality(graph, result);
  return { read: { ink, detour, bends, crossings, through: measureRouteFaults(graph, result).through, corners, sight }, points: result.routes.map((r) => JSON.stringify(r.points)), result };
}

/** This function gives the row of one pack and one seed. */
export function shapeRow(pack: PackName, seed: number): ShapeRow {
  const graph = circlePack(pack, seed);
  const box = readArm(graph, false);
  const disc = readArm(graph, true);
  return { pack, seed, moved: box.points.filter((p, i) => p !== disc.points[i]).length, box: box.read, disc: disc.read };
}

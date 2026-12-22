// The boards and the rows of the study of polygons, holes and ellipses (`docs/research/SHAPES.md`): made-up packs, and the read of `corners` with and without `trueShapes`.
import { segmentThroughShape, type Region } from "@mark1russell7/layout-contract";
import { TOLERANCE } from "../src/bench/properties.ts";
import { rng } from "../src/fixtures.ts";
import type { Point } from "../src/geom.ts";
import type { Edge, Graph, Node, Result } from "../src/model.ts";
import { outlineOf, segmentThroughOutline } from "../src/outlines.ts";
import { cornersRouter } from "../src/routers/corners.ts";
import { packEdges, readArm, SIDE, type ShapeRead } from "./true-shape-rows.ts";

/** The packs of the study. In `loose`, diamonds and ellipses take turns, and no two boxes touch. In `diamonds` and `ellipses`, the boxes of two rows overlap, but no two shapes touch. In `rings`, each frame has a hole with 5 boxes in it. */
export const OUTLINE_PACKS = ["loose", "diamonds", "ellipses", "rings"] as const;
export type OutlinePack = (typeof OUTLINE_PACKS)[number];

/** The sizes of the pack `rings`. They are the count of frames, the side of a frame, the width of its wall and the side of a box. */
const [RINGS, OUTER, WALL, INNER] = [16, 240, 20, 30] as const;

/** This function makes a pack of slim shapes in rows. Each second row has a shift of half a step, so its shapes stand in the gaps of the row above. */
function slimPack(seed: number, rowStep: number, shapeOf: (w: number, h: number, col: number) => Region): Graph {
  const random = rng(seed);
  const nodes: Node[] = [];
  for (let row = 0; row < SIDE; row++) {
    for (let col = 0; col < SIDE; col++) {
      const share = 0.85 + 0.15 * random();
      const [w, h] = [90 * share, 50 * share];
      const [cx, cy] = [(col + (row % 2) / 2) * 110, row * rowStep];
      nodes.push({ id: `c${row * SIDE + col}`, box: { x: cx - w / 2, y: cy - h / 2, w, h }, shape: shapeOf(w, h, col) });
    }
  }
  return { nodes, edges: packEdges(random) };
}

/** This function makes the pack of frames. The edges join the 5 boxes in one hole, each with each, so no edge must go through a frame. */
function ringPack(seed: number): Graph {
  const random = rng(seed);
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const square = (at: number, side: number): [number, number][] => [[at, at], [at + side, at], [at + side, at + side], [at, at + side]];
  for (let k = 0; k < RINGS; k++) {
    const [x, y] = [(k % 4) * (OUTER + 40), Math.floor(k / 4) * (OUTER + 40)];
    nodes.push({ id: `ring${k}`, box: { x, y, w: OUTER, h: OUTER }, shape: { kind: "polygon", points: square(0, OUTER), holes: [square(WALL, OUTER - 2 * WALL)] } });
    for (const [i, [u, v]] of [[0.2, 0.2], [0.8, 0.2], [0.5, 0.5], [0.2, 0.8], [0.8, 0.8]].entries()) {
      const at = (share: number): number => WALL + share * (OUTER - 2 * WALL) - INNER / 2 + 10 * (random() - 0.5);
      nodes.push({ id: `b${k}-${i}`, box: { x: x + at(u!), y: y + at(v!), w: INNER, h: INNER } });
      for (let j = 0; j < i; j++) edges.push({ id: `e${edges.length}`, source: { node: `b${k}-${j}` }, target: { node: `b${k}-${i}` } });
    }
  }
  return { nodes, edges };
}

/** This function makes a pack of the study from a seed. */
export function outlinePack(name: OutlinePack, seed: number): Graph {
  if (name === "rings") return ringPack(seed);
  const ellipse = (w: number, h: number): Region => ({ kind: "ellipse", cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2 });
  const diamond = (w: number, h: number): Region => ({ kind: "polygon", points: [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]] });
  if (name === "loose") return slimPack(seed, 74, (w, h, col) => (col % 2 === 0 ? ellipse(w, h) : diamond(w, h)));
  return name === "ellipses" ? slimPack(seed, 44, ellipse) : slimPack(seed, 38, diamond);
}

/** This function counts the routes that go through the true shape of a node that is not one of their ends. The measure `through` reads the box of a polygon and of an ellipse. */
export function throughShapes(graph: Graph, result: Result): number {
  const shapes = graph.nodes.map((n) => {
    const outline = outlineOf(n);
    const box = { id: n.id, ...n.box };
    return { id: n.id, hit: (a: Point, b: Point): boolean => (outline === undefined ? segmentThroughShape(a, b, box, TOLERANCE) : segmentThroughOutline(a, b, outline, TOLERANCE)) };
  });
  const edges = new Map(graph.edges.map((e) => [e.id, e]));
  return result.routes.filter((r) => {
    const e = edges.get(r.edge)!;
    return shapes.some((s) => s.id !== e.source.node && s.id !== e.target.node && r.points.some((p, i) => i > 0 && s.hit(r.points[i - 1]!, p)));
  }).length;
}

/** One row of the study. `through` counts the shapes in the two arms. */
export interface OutlineRow {
  readonly pack: OutlinePack;
  readonly seed: number;
  readonly edges: number;
  readonly moved: number;
  readonly box: ShapeRead;
  readonly shape: ShapeRead;
}

/** This function gives the row of one pack and one seed. */
export function outlineRow(pack: OutlinePack, seed: number): OutlineRow {
  const graph = outlinePack(pack, seed);
  const box = readArm(graph, false);
  const shape = readArm(graph, true);
  const through = (trueShapes: boolean): number => throughShapes(graph, cornersRouter({ name: "corners", trueShapes }).route(graph));
  return {
    pack,
    seed,
    edges: graph.edges.length,
    moved: box.points.filter((p, i) => p !== shape.points[i]).length,
    box: { ...box.read, through: through(false) },
    shape: { ...shape.read, through: through(true) },
  };
}

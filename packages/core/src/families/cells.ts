// The family `cells`: one board under each value of the routing cells (obstacles, groups, ports, shapes, sizes and counts).
// The other families are worst cases, and each one has its own places and edges. Here the values of the cells change one factor of one board.
import { edgeStep, randomInt, stepRandom, type CorpusDimension, type DimensionValues, type EdgeStepParams, type Region } from "@mark1russell7/layout-contract";
import { inputGraph, type LayoutCell, type LayoutObstacle } from "../bench/screen/forms.ts";
import type { Box } from "../geom.ts";
import type { Graph } from "../model.ts";
import { changedDimensions, enumDimension, type HighwaysBoard, type HighwaysFamily } from "./model.ts";

/** The values of the dimension `obstacles` of `cells`: the values of the cell `obstacles`. */
export const CELL_OBSTACLES: readonly ["none", "center", "scattered", "wall", "corridors", "touching", "edge"] = Object.freeze(["none", "center", "scattered", "wall", "corridors", "touching", "edge"] as const);

/** The values of the dimension `groups` of `cells`: the values of the cell `groups`. */
export const CELL_GROUPS: readonly ["none", "flat", "nested"] = Object.freeze(["none", "flat", "nested"] as const);

/** The values of the dimension `ports` of `cells`: the values of the cell `ports`. */
export const CELL_PORTS: readonly ["free", "sides", "fixed"] = Object.freeze(["free", "sides", "fixed"] as const);

/** The values of the dimension `itemShape` of `cells`: the shape kinds of the boxes. `mixed` picks a kind for each box. */
export const CELL_SHAPES: readonly ["rect", "polygon", "circle", "mixed"] = Object.freeze(["rect", "polygon", "circle", "mixed"] as const);

/** The values of the dimension `sizes` of `cells`: the values of the cell `sizes`, with the default first. */
export const CELL_SIZES: readonly ["uniform", "identical", "nearIdentical", "heavyTail", "bimodal", "extremeAspect"] = Object.freeze(["uniform", "identical", "nearIdentical", "heavyTail", "bimodal", "extremeAspect"] as const);

/** The values of the dimension `count` of `cells`: the values of the cell `count`. */
export const CELL_COUNTS: readonly ["1", "10", "100", "1k", "10k"] = Object.freeze(["1", "10", "100", "1k", "10k"] as const);

/** The number of boxes of each value of `count`. The value `100` has 64 boxes: 8 full blocks around the free block. */
const BOXES: Readonly<Record<string, number>> = Object.freeze({ "1": 1, "10": 10, "100": 64, "1k": 1000, "10k": 10_000 });

/** The values of the dimension `edgeDensity` of `cells`. */
const DENSITIES = Object.freeze(["sparse", "medium", "dense"] as const);

/** The values of the dimension `edgeShape` of `cells`. The shape `hubs` of `edgeStep` is not a value of the cell, so it is not here. */
const EDGE_SHAPES = Object.freeze(["random", "clustered", "hubChain", "longRange", "tree", "bundled"] as const);

/** The size of a slot. Each box has its own slot, so no two boxes overlap. */
const SLOT = Object.freeze({ w: 96, h: 64 });
/** The slots of a block. A block holds one cluster of `edgeStep`: 8 boxes in 12 slots. */
const BLOCK = Object.freeze({ cols: 4, rows: 3 });
/** The boxes of a block: the size of a cluster of `edgeStep`. */
const CLUSTER = 8;
/** The free space between two blocks. */
const GUTTER = 96;
/** The size of a block. */
const BLOCK_W = BLOCK.cols * SLOT.w;
const BLOCK_H = BLOCK.rows * SLOT.h;
/** The width of a door in a wall. */
const DOOR = 48;

/** The blocks of a board: `side` by `side` blocks, and the block `middle` has no box. */
interface Blocks {
  readonly side: number;
  readonly middle: number;
  /** The size of the board. */
  readonly w: number;
  readonly h: number;
}

/** This function gives the smallest square of blocks that holds `clusters` clusters and one free block. A square of 2 or more has a gutter for each kind of obstacle. */
function blocksOf(clusters: number): Blocks {
  let side = 2;
  while (side * side - 1 < clusters) side++;
  return { side, middle: Math.floor((side * side) / 2), w: side * BLOCK_W + (side - 1) * GUTTER, h: side * BLOCK_H + (side - 1) * GUTTER };
}

/** This function gives the top-left corner of the block `b` of a board. */
const blockAt = ({ side }: Blocks, b: number): { x: number; y: number } => ({ x: (b % side) * (BLOCK_W + GUTTER), y: Math.floor(b / side) * (BLOCK_H + GUTTER) });

/**
 * This function draws the size of one box. Each size fits in a slot with a free space of 8 units, so the places do not depend on the value of `sizes`.
 * - `identical`: each box is 56 by 36.
 * - `nearIdentical`: each side is at most 4% away from 56 by 36.
 * - `heavyTail`: the size is a constant divided by a random number. Most boxes are small, and a few boxes fill their slot.
 * - `bimodal`: one box of four is large, and the other boxes are small.
 * - `extremeAspect`: long thin bars, across or down.
 */
function drawSize(value: string, random: () => number): { w: number; h: number } {
  switch (value) {
    case "uniform":
      return { w: 4 * randomInt(random, 10, 18), h: 4 * randomInt(random, 6, 11) };
    case "identical":
      return { w: 56, h: 36 };
    case "nearIdentical":
      return { w: randomInt(random, 54, 58), h: randomInt(random, 35, 37) };
    case "heavyTail": {
      const rank = randomInt(random, 1, 40);
      return { w: 16 + Math.floor(72 / rank), h: 12 + Math.floor(44 / rank) };
    }
    case "bimodal":
      return randomInt(random, 0, 3) === 0 ? { w: randomInt(random, 76, 88), h: randomInt(random, 48, 56) } : { w: randomInt(random, 20, 28), h: randomInt(random, 14, 20) };
    case "extremeAspect":
      return randomInt(random, 0, 1) === 0 ? { w: randomInt(random, 76, 88), h: randomInt(random, 6, 10) } : { w: randomInt(random, 6, 10), h: randomInt(random, 48, 56) };
    default:
      throw new RangeError(`The dimension "sizes" is ${value}, not a value of the cell.`);
  }
}

/** This function gives `n` different numbers from 0 to `of - 1`, in a random order. */
function pick(random: () => number, of: number, n: number): number[] {
  const list = Array.from({ length: of }, (_, i) => i);
  for (let i = 0; i < n; i++) {
    const j = randomInt(random, i, of - 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list.slice(0, n);
}

/** This function gives the pieces of a wall from 0 to `length` with one door in each of `doors` equal parts. The door is at a random place of its part. */
function wallPieces(random: () => number, length: number, doors: number): (readonly [number, number])[] {
  const part = Math.floor(length / doors);
  const pieces: (readonly [number, number])[] = [];
  let from = 0;
  for (let d = 0; d < doors; d++) {
    const door = d * part + randomInt(random, 16, part - DOOR - 16);
    pieces.push([from, door - from]);
    from = door + DOOR;
  }
  pieces.push([from, length - from]);
  return pieces;
}

/** This function gives the obstacle boxes of a value of `obstacles`. `free` gives the slots of the blocks with no box. No obstacle overlaps a box. */
function obstacleBoxes(value: string, seed: number, blocks: Blocks, free: readonly { x: number; y: number }[]): Box[] {
  const random = stepRandom(seed, "obstacles");
  const middle = blockAt(blocks, blocks.middle);
  const gutters = Array.from({ length: blocks.side - 1 }, (_, g) => g);
  switch (value) {
    case "none":
      return [];
    case "center": {
      // One large obstacle in the block in the middle.
      const w = 4 * randomInt(random, 60, 90);
      const h = 4 * randomInt(random, 30, 45);
      return [{ x: middle.x + (BLOCK_W - w) / 2, y: middle.y + (BLOCK_H - h) / 2, w, h }];
    }
    case "scattered":
      // Small obstacles in 12 free slots, among the boxes. A board of a few boxes has fewer free slots.
      return pick(random, free.length, Math.min(12, free.length)).map((i) => {
        const at = free[i]!;
        const w = 4 * randomInt(random, 8, 16);
        const h = 4 * randomInt(random, 5, 10);
        return { x: at.x + (SLOT.w - w) / 2, y: at.y + (SLOT.h - h) / 2, w, h };
      });
    case "wall": {
      // One wall from the top to the bottom, in one of the gutters, with one door.
      const x = BLOCK_W + randomInt(random, 0, blocks.side - 2) * (BLOCK_W + GUTTER) + GUTTER / 2 - 8;
      return wallPieces(random, blocks.h, 1).map(([y, h]) => ({ x, y, w: 16, h }));
    }
    case "corridors":
      // Two parallel walls in each gutter from left to right, with a corridor of 32 units between them. Each wall has two doors.
      return gutters.flatMap((g) => {
        const top = BLOCK_H + g * (BLOCK_H + GUTTER) + 20;
        return [top, top + 44].flatMap((y) => wallPieces(random, blocks.w, 2).map(([x, w]) => ({ x, y, w, h: 12 })));
      });
    case "touching": {
      // A stair of 4 obstacles in the block in the middle. Each obstacle touches the next one along a half of its side.
      const down = random() < 0.5;
      return Array.from({ length: 4 }, (_, i) => ({ x: middle.x + i * SLOT.w, y: middle.y + 16 + 32 * (down ? i : 3 - i), w: SLOT.w, h: 64 }));
    }
    case "edge":
      // One obstacle for each block along each side of the board, outside of the boxes. They close a part of the way around the board.
      return [...gutters, blocks.side - 1].flatMap((b) => {
        const x = b * (BLOCK_W + GUTTER) + randomInt(random, 0, 120);
        const y = b * (BLOCK_H + GUTTER) + randomInt(random, 0, 60);
        return [
          { x, y: -56, w: 240, h: 40 },
          { x, y: blocks.h + 16, w: 240, h: 40 },
          { x: -56, y, w: 40, h: 120 },
          { x: blocks.w + 16, y, w: 40, h: 120 },
        ];
      });
    default:
      throw new RangeError(`The dimension "obstacles" is ${value}, not a value of the cell.`);
  }
}

/** This function gives the shape of a box, relative to its top-left corner, or `undefined` for a rectangle. */
function shapeOf(kind: string, w: number, h: number): Region | undefined {
  if (kind === "circle") return { kind: "circle", cx: w / 2, cy: h / 2, r: Math.min(w, h) / 2 };
  if (kind !== "polygon") return undefined;
  const points = [[0, h / 2], [w / 4, 0], [(3 * w) / 4, 0], [w, h / 2], [(3 * w) / 4, h], [w / 4, h]] as const;
  return { kind: "polygon", points };
}

/** This function gives the board of `cells`: the boxes in blocks around a free block, and the edges of `edgeStep`. The obstacles come after the boxes. */
function cellsBoard(seed: number, dims: DimensionValues): { graph: Graph; obstacles: readonly string[] } {
  const value = (name: string): string => String(dims[name]);
  const sizes = stepRandom(seed, "sizes");
  const bare = Array.from({ length: BOXES[value("count")]! }, (_, i) => ({ id: `b${i}`, ...drawSize(value("sizes"), sizes) }));
  const clusters = Math.ceil(bare.length / CLUSTER);
  const blocks = blocksOf(clusters);
  const edges: EdgeStepParams = {
    edgeDensity: value("edgeDensity") as EdgeStepParams["edgeDensity"],
    edgeShape: value("edgeShape") as EdgeStepParams["edgeShape"],
  };
  const topology = { schema: "layout-input/1", id: "cells", seed, boxes: bare, edges: [] } as unknown as Parameters<typeof edgeStep>[0];
  // The step gives the same clusters for each value of `groups` and `ports`. The places read the clusters.
  // Thus the boxes of a group are together on each arm.
  const clusterOf = edgeStep(topology, { ...edges, groups: "flat" }, seed).boxes.map((b) => Number(String(b.group).slice(1)));
  const joined = edgeStep(topology, { ...edges, groups: value("groups") as "none", ports: value("ports") as "free" }, seed);

  const places = stepRandom(seed, "places");
  const kinds = stepRandom(seed, "shapes");
  const free: { x: number; y: number }[] = [];
  const slots = Array.from({ length: clusters }, (_, c) => {
    const block = blockAt(blocks, c < blocks.middle ? c : c + 1);
    const order = pick(places, BLOCK.cols * BLOCK.rows, BLOCK.cols * BLOCK.rows).map((s) => ({ x: block.x + (s % BLOCK.cols) * SLOT.w, y: block.y + Math.floor(s / BLOCK.cols) * SLOT.h }));
    free.push(...order.slice(CLUSTER));
    return order.slice(0, CLUSTER);
  });
  const itemShape = value("itemShape");
  const boxes = joined.boxes.map((b, i) => {
    const at = slots[clusterOf[i]!]!.pop()!;
    const kind = itemShape === "mixed" ? CELL_SHAPES[randomInt(kinds, 0, 2)]! : itemShape;
    const shape = shapeOf(kind, b.w, b.h);
    // A gap of 8 units or more stays between two boxes of one block.
    return { ...b, x: at.x + 4 + randomInt(places, 0, SLOT.w - b.w - 8), y: at.y + 4 + randomInt(places, 0, SLOT.h - b.h - 8), ...(shape ? { shape } : {}) };
  });
  const obstacles = obstacleBoxes(value("obstacles"), seed, blocks, free).map((box, i): LayoutObstacle => ({ id: `o${i}`, region: { kind: "rect", ...box } }));
  const graph = inputGraph({ id: "cells", boxes: boxes as Parameters<typeof inputGraph>[0]["boxes"], obstacles, edges: joined.edges ?? [] });
  return { graph, obstacles: obstacles.map((o) => o.id) };
}

/** The dimensions of `cells`. Each one is a dimension of the cell of an input, with the values of the cell. */
const CELLS_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  enumDimension("obstacles", CELL_OBSTACLES, "none", "The obstacles of the board. The boxes and the edges are the same for each value."),
  enumDimension("groups", CELL_GROUPS, "none", "The groups of the boxes in `data.group`: no group, one level, or two levels with a path."),
  enumDimension("ports", CELL_PORTS, "free", "The plugs: none, a side for each end, or a fixed place on 20% of the boxes."),
  enumDimension("itemShape", CELL_SHAPES, "rect", "The shape of each box in its rectangle. The routers read the rectangle, and the measure of the hits reads the shape."),
  enumDimension("sizes", CELL_SIZES, "uniform", "The sizes of the boxes. Each box stays in its slot, and the edges are the same for each value."),
  enumDimension("count", CELL_COUNTS, "100", "The number of boxes: 1, 10, 64, 1000 or 10,000. A board of 1 box has no edge."),
  enumDimension("edgeDensity", DENSITIES, "medium", "The edges for each box: 0.5, 1.5 or 4."),
  enumDimension("edgeShape", EDGE_SHAPES, "clustered", "The shape of the edges of `edgeStep`. A cluster is a block of the board."),
]);

/**
 * The family `cells`: 64 boxes in 8 blocks around a free block. A dimension for each routing cell changes one factor of the board.
 * With one seed, the boxes are the same for each value of `obstacles`, `groups`, `ports`, `itemShape` and the two dimensions of the edges.
 * Each value of `sizes` keeps the slot of each box. The two ends of each edge are the same for each value of the 5 dimensions before `count`.
 * Thus two boards of one seed make a pair, and the control of each pair is the board with the defaults.
 * Each part of the board has its own stream (`stepRandom`), and the edges come from the shared `edgeStep` of the contract.
 */
export const CELLS: HighwaysFamily = Object.freeze({
  name: "cells",
  version: 1,
  owner: "highways",
  meaning: "One board under each value of the routing cells: obstacles, groups, ports, and the shapes, sizes and count of the boxes.",
  dimensions: CELLS_DIMENSIONS,
  seeding: "stepRandom of the input seed, with one stream for each step: sizes, edges, ports, places, shapes and obstacles.",
  crossEngine: "exact" as const,
  generate: (seed: number, dims: DimensionValues): HighwaysBoard => {
    const { graph, obstacles } = cellsBoard(seed, dims);
    return { graph, generator: { name: "family.cells", version: 1, params: changedDimensions(CELLS_DIMENSIONS, dims), seed }, ...(obstacles.length > 0 ? { obstacles } : {}) };
  },
});

/** This function gives the cell of a board of `cells` from its dimension values. The missing values are the defaults. A board of 1 box has no edge, so its cell does not declare the edges. */
export function cellsCell(dims: Readonly<Record<string, string>>): LayoutCell {
  const full = { ...Object.fromEntries(CELLS_DIMENSIONS.map((d) => [d.name, String(d.default)])), ...dims };
  const { edgeDensity, edgeShape, ...rest } = full as Record<string, string>;
  return { containerSize: "freeAspect", containerShape: "rect", mode: "offline", ...rest, ...(rest["count"] === "1" ? {} : { edgeDensity, edgeShape }) } as LayoutCell;
}

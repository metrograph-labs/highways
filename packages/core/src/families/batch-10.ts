// The families of batch 10 of FAMILIES-WEEKLY: narrow boards. `weekly.ts` puts them after the families of batch 9.
// The record `scripts/data/family-order/batch-10.json` ranks the candidates of the batch. A genetic search chose the defaults, with one row for each evaluation in `scripts/data/family-hard`.
// Each family uses only the stream of the registry, whole numbers and `Math.floor`. A place of a pin is one division. Thus each family is `exact`.
import type { CorpusDimension } from "@mark1russell7/layout-contract";
import type { Port } from "../model.ts";
import { caseFamily, count } from "./cases.ts";
import { Builder, ceilSqrt, choose, int, SEEDING, shuffle } from "./coverage.ts";
import type { HighwaysFamily } from "./model.ts";

/** The dimensions of `treemap`. */
const TREEMAP_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("boxes", 2, 240, 19, "The number of boxes. A region that is too small for a cut stays one box, so the board can have fewer."),
  count("gap", 1, 40, 1, "The free space between two boxes, in units."),
  count("skew", 0, 30, 30, "The largest change of the place of a cut, in percent of the side of the region."),
  count("edges", 0, 240, 129, "The number of tries for an edge between two boxes."),
]);

/**
 * The family `treemap`: one rectangle that cuts divide into boxes, as in B. Shneiderman, "Tree Visualization with Tree-Maps", ACM Transactions on Graphics 11(1), 1992.
 * Boxes of many sizes fill the board, and the free space is only the thin lines of the cuts. Most cuts end at another cut, so a long way turns at each one.
 * At the defaults, a cut is 1 unit wide. No route can keep a free space there, and each router needs its own answer.
 */
export const TREEMAP: HighwaysFamily = caseFamily({
  name: "treemap",
  meaning: "A rectangle that cuts divide into boxes of many sizes, with free space only in the thin lines of the cuts.",
  dimensions: TREEMAP_DIMENSIONS,
  generator: "family.treemap",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const [gap, skew] = [v["gap"]!, v["skew"]!];
    const side = ceilSqrt(v["boxes"]!);
    const ids: string[] = [];
    // A region keeps 16 units for each side of a cut, so no box has a side below 16.
    const cut = (x: number, y: number, w: number, h: number, n: number): void => {
      const long = Math.max(w, h);
      if (n === 1 || long < gap + 32) return void ids.push(b.node(`b${ids.length}`, x, y, w, h));
      const first = Math.floor(n / 2);
      const share = Math.floor((100 * first) / n) + int(random, -skew, skew);
      const a = Math.min(long - gap - 16, Math.max(16, Math.floor(((long - gap) * share) / 100)));
      if (w >= h) {
        cut(x, y, a, h, first);
        cut(x + a + gap, y, w - a - gap, h, n - first);
      } else {
        cut(x, y, w, a, first);
        cut(x, y + a + gap, w, h - a - gap, n - first);
      }
    };
    cut(0, 0, side * 120, side * 80, v["boxes"]!);
    for (let e = 0; e < v["edges"]!; e++) b.link({ node: ids[int(random, 0, ids.length - 1)]! }, { node: ids[int(random, 0, ids.length - 1)]! });
    return b.graph();
  },
});

/** The dimensions of `macro-pins`. */
const MACRO_PINS_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("cols", 1, 10, 2, "The number of columns of blocks."),
  count("rows", 1, 10, 1, "The number of rows of blocks."),
  count("pins", 1, 24, 6, "The number of pins on each side of a block."),
  count("pitch", 4, 40, 15, "The distance between two pins next to each other, in units."),
  count("gap", 16, 240, 37, "The free space between two blocks, in units."),
  count("nets", 0, 300, 160, "The number of tries for a net. A net joins two pins of two blocks, and each pin has one net at most. A try with two pins of one block gives no net."),
]);

/** The four sides of a block, in the order of the pins. */
const SIDES = ["north", "east", "south", "west"] as const;

/**
 * The family `macro-pins`: large blocks of a chip with a row of near pins on each of the four sides. A net joins two pins at random.
 * Thus many nets start on the side of a block that is away from the other end, and they go around the block. The nets of near pins want the same lane.
 * At the defaults, two blocks stand next to each other. A try with two pins of one block gives no net, so approximately half of the tries stay.
 */
export const MACRO_PINS: HighwaysFamily = caseFamily({
  name: "macro-pins",
  meaning: "Large blocks with a row of near pins on each side, and nets that start on any side.",
  dimensions: MACRO_PINS_DIMENSIONS,
  generator: "family.macro-pins",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const [cols, rows, pins] = [v["cols"]!, v["rows"]!, v["pins"]!];
    const size = (pins + 1) * v["pitch"]!;
    const ports = SIDES.flatMap((side) => Array.from({ length: pins }, (_, i): Port => ({ id: `${side[0]}${i}`, side, along: (i + 1) / (pins + 1) })));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) b.node(`m${r * cols + c}`, c * (size + v["gap"]!), r * (size + v["gap"]!), size, size, { ports });
    const all = cols * rows * ports.length;
    const order = shuffle(random, all);
    for (let n = 0; n < Math.min(v["nets"]!, Math.floor(all / 2)); n++) {
      const [s, t] = [order[2 * n]!, order[2 * n + 1]!];
      const end = (i: number): { node: string; port: string } => ({ node: `m${Math.floor(i / ports.length)}`, port: ports[i % ports.length]!.id });
      b.link(end(s), end(t));
    }
    return b.graph();
  },
});

/** The dimensions of `random-blocks`. */
const RANDOM_BLOCKS_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("cols", 2, 40, 3, "The number of columns of cells."),
  count("rows", 2, 40, 2, "The number of rows of cells."),
  count("cell", 24, 120, 81, "The width and the height of a cell, in units."),
  count("blocked", 0, 40, 17, "The share of the cells that a block fills, in percent."),
  count("nodes", 2, 80, 5, "The number of nodes. Each node takes its own free cell."),
  count("edges", 0, 160, 68, "The number of tries for an edge between two nodes."),
]);

/**
 * The family `random-blocks`: a grid with a block in a random share of its cells. Two blocks next to each other touch, so the blocks grow into random walls.
 * It has the form of the random maps of N. Sturtevant, "Benchmarks for Grid-Based Pathfinding", IEEE Transactions on Computational Intelligence and AI in Games 4(2), 2012.
 * The code makes its own blocks, and it copies no map of the benchmark. An edge joins two nodes only when a way of free cells joins them.
 * At the defaults, one block and five nodes fill a board of six cells, so the edges fight for the space between the nodes.
 */
export const RANDOM_BLOCKS: HighwaysFamily = caseFamily({
  name: "random-blocks",
  meaning: "Blocks in random cells of a grid, as the random maps of the path finding benchmarks.",
  dimensions: RANDOM_BLOCKS_DIMENSIONS,
  generator: "family.random-blocks",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const [cols, rows, cell] = [v["cols"]!, v["rows"]!, v["cell"]!];
    const solid = new Set(choose(random, cols * rows, Math.floor((cols * rows * v["blocked"]!) / 100)));
    const free = Array.from({ length: cols * rows }, (_, i) => i).filter((i) => !solid.has(i));
    // Each free cell gets the first cell of its region. Two cells with a shared side are in one region.
    const region = new Map<number, number>();
    for (const first of free) {
      if (region.has(first)) continue;
      const stack = [first];
      region.set(first, first);
      while (stack.length > 0) {
        const i = stack.pop()!;
        const x = i % cols;
        for (const j of [x > 0 ? i - 1 : -1, x + 1 < cols ? i + 1 : -1, i - cols, i + cols]) {
          if (j < 0 || j >= cols * rows || solid.has(j) || region.has(j)) continue;
          region.set(j, first);
          stack.push(j);
        }
      }
    }
    for (const i of [...solid].sort((p, q) => p - q)) b.node(`b${i}`, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
    const at = choose(random, free.length, v["nodes"]!).map((i) => free[i]!);
    const [w, h] = [Math.floor(cell / 2), Math.floor(cell / 3)];
    at.forEach((i, n) => b.node(`n${n}`, (i % cols) * cell + Math.floor((cell - w) / 2), Math.floor(i / cols) * cell + Math.floor((cell - h) / 2), w, h));
    for (let e = 0; e < v["edges"]!; e++) {
      const [s, t] = [int(random, 0, at.length - 1), int(random, 0, at.length - 1)];
      if (region.get(at[s]!) === region.get(at[t]!)) b.link({ node: `n${s}` }, { node: `n${t}` });
    }
    return b.graph();
  },
});

/** The families of batch 10, from the farthest to the nearest: the order of the record. */
export const BATCH_10: readonly HighwaysFamily[] = Object.freeze([TREEMAP, MACRO_PINS, RANDOM_BLOCKS]);

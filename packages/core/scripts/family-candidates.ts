/**
 * The candidates of the weekly families that stayed out. The record `family-order/1` gives the reason. On five of them, the routers have almost the same order as on a family that is in the generator.
 *
 * `random-blocks` keeps the rule, but a batch has at most 8 families and it is the ninth. It is the first candidate of the next batch.
 * They stay here, so that the script makes the whole record again. A new candidate goes into this file first, and it moves to `src/families` only after a read that puts it in.
 */
import type { CorpusDimension } from "@mark1russell7/layout-contract";
import { BATCH_9 } from "../src/families/batch-9.ts";
import { caseFamily, count } from "../src/families/cases.ts";
import { Builder, ceilSqrt, choose, int, SEEDING, shuffle } from "../src/families/coverage.ts";
import type { HighwaysFamily } from "../src/families/model.ts";
import type { Port } from "../src/model.ts";

/** The dimensions of `service-map`. */
const SERVICE_MAP_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("services", 1, 200, 24, "The number of services."),
  count("tiers", 1, 8, 3, "The number of tiers of services between the gateways and the stores."),
  count("gateways", 1, 12, 2, "The number of gateways above the first tier."),
  count("stores", 1, 40, 6, "The number of databases and queues below the last tier."),
  count("calls", 0, 8, 2, "The largest number of calls of a service to services of a later tier."),
  count("skew", 1, 6, 3, "The number of draws for the store of a service. The first store of the draws wins, so a larger value gives a more popular first store."),
  count("gap", 16, 160, 56, "The free space between two boxes, in units."),
]);

/**
 * The family `service-map`: the map of the services of a web system. The gateways are at the top, then the tiers of services, then the databases and the queues.
 * Each service uses one or two stores, and a few stores are popular. Thus many edges go down past the lower tiers to the same boxes. The data is made up.
 */
export const SERVICE_MAP: HighwaysFamily = caseFamily({
  name: "service-map",
  meaning: "The services of a web system: gateways, tiers of services, and a few popular stores that most services use.",
  dimensions: SERVICE_MAP_DIMENSIONS,
  generator: "family.service-map",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const gap = v["gap"]!;
    const [w, h] = [96, 40];
    const tiers: string[][] = Array.from({ length: v["tiers"]! }, () => []);
    for (let i = 0; i < v["services"]!; i++) tiers[i % v["tiers"]!]!.push(`s${i}`);
    const rows = [Array.from({ length: v["gateways"]! }, (_, i) => `g${i}`), ...tiers, Array.from({ length: v["stores"]! }, (_, i) => `d${i}`)];
    const wide = Math.max(...rows.map((r) => r.length));
    rows.forEach((row, r) => {
      const left = Math.floor(((wide - row.length) * (w + gap)) / 2);
      row.forEach((id, i) => b.node(id, left + i * (w + gap) + int(random, 0, Math.floor(gap / 4)), r * (h + gap), w, h));
    });
    for (const id of tiers[0]!) b.link({ node: `g${int(random, 0, v["gateways"]! - 1)}` }, { node: id });
    tiers.forEach((tier, t) => {
      const later = tiers.slice(t + 1).flat();
      for (const id of tier) {
        if (later.length > 0) for (let k = int(random, 0, v["calls"]!); k > 0; k--) b.link({ node: id }, { node: later[int(random, 0, later.length - 1)]! });
        for (let k = int(random, 1, 2); k > 0; k--) {
          let store = v["stores"]! - 1;
          for (let d = 0; d < v["skew"]!; d++) store = Math.min(store, int(random, 0, v["stores"]! - 1));
          b.link({ node: id }, { node: `d${store}` });
        }
      }
    });
    return b.graph();
  },
});

/** The dimensions of `import-graph`. */
const IMPORT_GRAPH_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("packages", 1, 24, 6, "The number of packages. Each package is a frame with its files in a grid."),
  count("files", 1, 36, 9, "The largest number of files in a package."),
  count("imports", 0, 8, 2, "The largest number of imports of a file."),
  count("inside", 0, 100, 70, "The chance that an import stays in its package, in percent. Each other import goes to the first file of a package."),
  count("gap", 8, 80, 24, "The free space between two files, in units. Two packages have two times this space."),
]);

/**
 * The family `import-graph`: the files of a code base and their imports. A package is a frame. An import inside a package goes to any earlier file.
 * An import of another package goes to the first file of it, as an index file. Thus each frame has one popular file, and its edges cross the frame. The data is made up.
 */
export const IMPORT_GRAPH: HighwaysFamily = caseFamily({
  name: "import-graph",
  meaning: "The files of a code base in the frames of their packages, with imports that meet at one index file for each package.",
  dimensions: IMPORT_GRAPH_DIMENSIONS,
  generator: "family.import-graph",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const n = v["packages"]!;
    const gap = v["gap"]!;
    const [w, h] = [72, 28];
    const across = ceilSqrt(v["files"]!);
    const tall = Math.ceil(v["files"]! / across);
    const [fw, fh] = [across * (w + gap) + gap, tall * (h + gap) + gap + 20];
    const cols = ceilSqrt(n);
    const files: string[][] = [];
    for (let p = 0; p < n; p++) {
      const [x, y] = [(p % cols) * (fw + 2 * gap), Math.floor(p / cols) * (fh + 2 * gap)];
      b.node(`p${p}`, x, y, fw, fh);
      files.push(Array.from({ length: int(random, Math.ceil(v["files"]! / 2), v["files"]!) }, (_, i) => b.node(`p${p}f${i}`, x + gap + (i % across) * (w + gap), y + 20 + gap + Math.floor(i / across) * (h + gap), w, h, { parent: `p${p}` })));
    }
    files.forEach((list, p) =>
      list.forEach((id, i) => {
        for (let k = int(random, 0, v["imports"]!); k > 0; k--) {
          if (int(random, 0, 99) < v["inside"]!) {
            if (i > 0) b.link({ node: id }, { node: list[int(random, 0, i - 1)]! });
          } else if (n > 1) b.link({ node: id }, { node: files[(p + int(random, 1, n - 1)) % n]![0]! });
        }
      }),
    );
    return b.graph();
  },
});

/** The dimensions of `cell-rows`. */
const CELL_ROWS_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("rows", 1, 16, 5, "The number of rows of cells."),
  count("cells", 2, 40, 10, "The number of cells in a row."),
  count("nets", 0, 200, 18, "The number of nets. A net joins one driver to each of its sinks."),
  count("sinks", 1, 8, 2, "The largest number of sinks of a net."),
  count("reach", 1, 40, 4, "The largest distance between a driver and a sink, in rows and in cells."),
  count("channel", 16, 200, 56, "The height of the free channel between two rows, in units."),
  count("feed", 0, 100, 25, "The chance of a free gap after a cell, in percent. A route crosses a row only at such a gap."),
]);

/**
 * The family `cell-rows`: rows of cells of a chip with channels between them, as in the placements of standard cells. The cells of a row touch each other.
 * A route crosses a row only at a gap between two cells. Each cell has plugs on its top side and its bottom side.
 */
export const CELL_ROWS: HighwaysFamily = caseFamily({
  name: "cell-rows",
  meaning: "Rows of chip cells that touch each other, with channels between the rows and few gaps through a row.",
  dimensions: CELL_ROWS_DIMENSIONS,
  generator: "family.cell-rows",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const [rows, cells, reach] = [v["rows"]!, v["cells"]!, v["reach"]!];
    const ports = [
      { id: "n", side: "north", along: 0.5 },
      { id: "s", side: "south", along: 0.5 },
    ] as const;
    for (let r = 0; r < rows; r++) {
      let x = 0;
      for (let c = 0; c < cells; c++) {
        const w = 24 * int(random, 2, 4);
        b.node(`r${r}c${c}`, x, r * (40 + v["channel"]!), w, 40, { ports });
        x += w + (int(random, 0, 99) < v["feed"]! ? 40 : 0);
      }
    }
    for (let n = 0; n < v["nets"]!; n++) {
      const [r, c] = [int(random, 0, rows - 1), int(random, 0, cells - 1)];
      for (let k = int(random, 1, v["sinks"]!); k > 0; k--) {
        const to = int(random, Math.max(0, r - reach), Math.min(rows - 1, r + reach));
        const at = int(random, Math.max(0, c - reach), Math.min(cells - 1, c + reach));
        // The plug of an end is on the side that faces the other end. Two cells of one row use the channel below them.
        b.link({ node: `r${r}c${c}`, port: to < r ? "n" : "s" }, { node: `r${to}c${at}`, port: to > r ? "n" : "s" });
      }
    }
    return b.graph();
  },
});

/** The dimensions of `rooms`. */
const ROOMS_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("cols", 1, 16, 5, "The number of rooms from left to right."),
  count("rows", 1, 16, 4, "The number of rooms from the top to the bottom."),
  count("room", 60, 320, 140, "The width and the height of a room, in units."),
  count("door", 16, 56, 32, "The width of a door, in units."),
  count("wall", 4, 24, 8, "The thickness of a wall, in units."),
  count("closed", 0, 60, 0, "The share of the walls with no door, in percent. The walls of a tree of rooms always keep their doors."),
  count("nodes", 2, 120, 20, "The number of nodes. The nodes take turns through the rooms."),
  count("edges", 0, 200, 24, "The number of tries for an edge between two nodes."),
]);

/**
 * The family `rooms`: a grid of square rooms with one door at a random place in each wall between two rooms.
 * It has the form of the room maps of N. Sturtevant, "Benchmarks for Grid-Based Pathfinding", IEEE Transactions on Computational Intelligence and AI in Games 4(2), 2012.
 * The code makes its own rooms, and it copies no map of the benchmark.
 */
export const ROOMS: HighwaysFamily = caseFamily({
  name: "rooms",
  meaning: "A grid of rooms with one door in each wall between two rooms, as the room maps of the path finding benchmarks.",
  dimensions: ROOMS_DIMENSIONS,
  generator: "family.rooms",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const [cols, rows, room, wall] = [v["cols"]!, v["rows"]!, v["room"]!, v["wall"]!];
    const pitch = room + wall;
    let walls = 0;
    const put = (x: number, y: number, w: number, h: number): void => void b.node(`w${walls++}`, x, y, w, h);
    put(0, 0, cols * pitch + wall, wall);
    put(0, rows * pitch, cols * pitch + wall, wall);
    put(0, wall, wall, rows * pitch - wall);
    put(cols * pitch, wall, wall, rows * pitch - wall);
    // A door stays 16 units away from the two ends of its wall.
    const door = Math.min(v["door"]!, room - 32);
    const place = (): number => int(random, 16, room - 16 - door);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        // The walls to the right of the first row and below each room are the tree: they always have a door.
        const [x, y] = [wall + c * pitch, wall + r * pitch];
        if (c + 1 < cols) {
          const shut = int(random, 0, 99) < v["closed"]! && r > 0;
          const at = place();
          if (shut) put(x + room, y, wall, room);
          else {
            put(x + room, y, wall, at);
            put(x + room, y + at + door, wall, room - at - door);
          }
        }
        if (r + 1 < rows) {
          const at = place();
          put(x, y + room, at, wall);
          put(x + at + door, y + room, room - at - door + (c + 1 < cols ? wall : 0), wall);
        }
      }
    // Four places in a room keep the nodes apart. A room takes more than four nodes only when the board has no free place, and then the board drops them.
    const places = shuffle(random, cols * rows);
    const n = Math.min(v["nodes"]!, 4 * cols * rows);
    const [w, h] = [Math.floor(room / 5), Math.floor(room / 7)];
    for (let i = 0; i < n; i++) {
      const cell = places[i % places.length]!;
      const k = Math.floor(i / places.length);
      const [qx, qy] = [k % 2, k === 1 || k === 2 ? 1 : 0];
      const [x, y] = [wall + (cell % cols) * pitch, wall + Math.floor(cell / cols) * pitch];
      b.node(`n${i}`, x + Math.floor(room / 6) + qx * Math.floor(room / 2), y + Math.floor(room / 6) + qy * Math.floor(room / 2), w, h);
    }
    for (let e = 0; e < v["edges"]!; e++) b.link({ node: `n${int(random, 0, n - 1)}` }, { node: `n${int(random, 0, n - 1)}` });
    return b.graph();
  },
});

/** The dimensions of `random-blocks`. */
const RANDOM_BLOCKS_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("cols", 2, 40, 16, "The number of columns of cells."),
  count("rows", 2, 40, 12, "The number of rows of cells."),
  count("cell", 24, 120, 48, "The width and the height of a cell, in units."),
  count("blocked", 0, 40, 25, "The share of the cells that a block fills, in percent."),
  count("nodes", 2, 80, 16, "The number of nodes. Each node takes its own free cell."),
  count("edges", 0, 160, 20, "The number of tries for an edge between two nodes."),
]);

/**
 * The family `random-blocks`: a grid with a block in a random share of its cells. Two blocks next to each other touch, so the blocks grow into random walls.
 * It has the form of the random maps of N. Sturtevant, "Benchmarks for Grid-Based Pathfinding", IEEE Transactions on Computational Intelligence and AI in Games 4(2), 2012.
 * The code makes its own blocks, and it copies no map of the benchmark. An edge joins two nodes only when a way of free cells joins them.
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

/** The dimensions of `scale-free`. */
const SCALE_FREE_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("nodes", 2, 240, 40, "The number of nodes."),
  count("links", 1, 6, 2, "The number of edges that each new node brings."),
  count("gap", 12, 120, 44, "The free space between two nodes, in units."),
]);

/**
 * The family `scale-free`: the graph of A.-L. Barabási and R. Albert, "Emergence of Scaling in Random Networks", Science 286, 1999, on a grid in a random order.
 * Each new node joins earlier nodes, and a node with more edges gets more new ones. Thus a few nodes have most of the edges.
 */
export const SCALE_FREE: HighwaysFamily = caseFamily({
  name: "scale-free",
  meaning: "A graph where a node with many edges gets more edges, on a grid in a random order.",
  dimensions: SCALE_FREE_DIMENSIONS,
  generator: "family.scale-free",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const n = v["nodes"]!;
    const cols = ceilSqrt(n);
    const at = shuffle(random, n);
    for (let i = 0; i < n; i++) b.node(`n${i}`, (at[i]! % cols) * (72 + v["gap"]!), Math.floor(at[i]! / cols) * (36 + v["gap"]!), 72, 36);
    // Each edge puts its two ends into the list, so a draw from the list prefers a node with many edges.
    const ends: number[] = [0];
    for (let i = 1; i < n; i++)
      for (let k = 0; k < Math.min(v["links"]!, i); k++) {
        const to = ends[int(random, 0, ends.length - 1)]!;
        b.link({ node: `n${i}` }, { node: `n${to}` });
        ends.push(i, to);
      }
    return b.graph();
  },
});

/** The dimensions of `treemap`. */
const TREEMAP_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("boxes", 2, 240, 36, "The number of boxes. A region that is too small for a cut stays one box, so the board can have fewer."),
  count("gap", 0, 40, 8, "The free space between two boxes, in units."),
  count("skew", 0, 30, 20, "The largest change of the place of a cut, in percent of the side of the region."),
  count("edges", 0, 240, 32, "The number of tries for an edge between two boxes."),
]);

/**
 * The family `treemap`: one rectangle that cuts divide into boxes, as in B. Shneiderman, "Tree Visualization with Tree-Maps", ACM Transactions on Graphics 11(1), 1992.
 * Boxes of many sizes fill the board, and the free space is only the thin lines of the cuts. Most cuts end at another cut, so a long way turns at each one.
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

/** The dimensions of `uneven-gaps`. */
const UNEVEN_GAPS_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("cols", 1, 24, 7, "The number of columns of boxes."),
  count("rows", 1, 24, 6, "The number of rows of boxes."),
  count("least", 0, 40, 2, "The smallest free space between two columns or two rows, in units."),
  count("extra", 0, 120, 38, "The largest space that a gap gets above the smallest one, in units."),
  count("edges", 0, 240, 34, "The number of tries for an edge between two boxes."),
]);

/**
 * The family `uneven-gaps`: a grid of boxes where each column gap and each row gap has its own random width. The board has thin gaps and wide gaps next to each other.
 * A thin gap has no room for the free space that a router keeps around a box, and the near wide gap has it. Thus the shortest way is often not a good way.
 */
export const UNEVEN_GAPS: HighwaysFamily = caseFamily({
  name: "uneven-gaps",
  meaning: "A grid of boxes with a random width of each gap, so thin gaps and wide gaps are next to each other.",
  dimensions: UNEVEN_GAPS_DIMENSIONS,
  generator: "family.uneven-gaps",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const [cols, rows] = [v["cols"]!, v["rows"]!];
    const line = (n: number, size: number): number[] => {
      const at = [0];
      for (let i = 1; i < n; i++) at.push(at[i - 1]! + size + v["least"]! + int(random, 0, v["extra"]!));
      return at;
    };
    const [xs, ys] = [line(cols, 88), line(rows, 40)];
    ys.forEach((y, r) => xs.forEach((x, c) => b.node(`r${r}c${c}`, x, y, 88, 40)));
    const any = (): string => `r${int(random, 0, rows - 1)}c${int(random, 0, cols - 1)}`;
    for (let e = 0; e < v["edges"]!; e++) b.link({ node: any() }, { node: any() });
    return b.graph();
  },
});

/** The dimensions of `macro-pins`. */
const MACRO_PINS_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("cols", 1, 10, 3, "The number of columns of blocks."),
  count("rows", 1, 10, 3, "The number of rows of blocks."),
  count("pins", 1, 24, 8, "The number of pins on each side of a block."),
  count("pitch", 4, 40, 12, "The distance between two pins next to each other, in units."),
  count("gap", 16, 240, 72, "The free space between two blocks, in units."),
  count("nets", 0, 300, 40, "The number of tries for a net. A net joins two pins of two blocks, and each pin has one net at most."),
]);

/** The four sides of a block, in the order of the pins. */
const SIDES = ["north", "east", "south", "west"] as const;

/**
 * The family `macro-pins`: large blocks of a chip with a row of near pins on each of the four sides. A net joins two pins at random.
 * Thus many nets start on the side of a block that is away from the other end, and they go around the block. The nets of near pins want the same lane.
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

/** The candidates that stayed out. */
export const STAYED_OUT: readonly HighwaysFamily[] = Object.freeze([SERVICE_MAP, IMPORT_GRAPH, CELL_ROWS, ROOMS, RANDOM_BLOCKS, SCALE_FREE]);

/** Each candidate of batch 9, the families that went in first. */
export const CANDIDATES: readonly HighwaysFamily[] = Object.freeze([...BATCH_9, ...STAYED_OUT]);

/** Each candidate of batch 10: the ones that stayed out of batch 9, and three new ones. */
export const CANDIDATES_10: readonly HighwaysFamily[] = Object.freeze([...STAYED_OUT, TREEMAP, UNEVEN_GAPS, MACRO_PINS]);

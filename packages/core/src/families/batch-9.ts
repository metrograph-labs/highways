// The weekly families of batch 9. Each one uses only the stream of the registry, whole numbers and `Math.floor`. Thus each family is `exact`.
// The record `scripts/data/family-order/record.json` ranks the candidates of the batch. `scripts/family-candidates.ts` has the candidates that stayed out.
import type { CorpusDimension } from "@mark1russell7/layout-contract";
import { caseFamily, count } from "./cases.ts";
import { Builder, choose, int, SEEDING } from "./coverage.ts";
import type { HighwaysFamily } from "./model.ts";

/** The dimensions of `commit-graph`. */
const COMMIT_GRAPH_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("commits", 2, 400, 48, "The number of commits. Each commit has its own row, the newest one at the top."),
  count("lanes", 1, 24, 5, "The largest number of open branches at one time. Each open branch has its own lane."),
  count("branch", 0, 100, 25, "The chance that a commit starts a new branch, in percent."),
  count("merge", 0, 100, 25, "The chance that a commit merges a second branch, in percent."),
  count("lane", 16, 160, 56, "The distance between two lanes, in units."),
  count("row", 20, 120, 36, "The distance between two rows, in units."),
]);

/**
 * The family `commit-graph`: the history of a repository, as a version control tool draws it. Each commit is a small box on its own row, in the lane of its branch.
 * An edge goes from a commit to each parent. A long branch gives a long edge past many rows, and a merge joins two lanes. The data is made up.
 */
export const COMMIT_GRAPH: HighwaysFamily = caseFamily({
  name: "commit-graph",
  meaning: "The history of a repository: one row for each commit, one lane for each branch, and merges between the lanes.",
  dimensions: COMMIT_GRAPH_DIMENSIONS,
  generator: "family.commit-graph",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    // The last commit of each lane. A lane with no commit is free. The walk goes from the oldest commit to the newest one.
    const tips: (string | undefined)[] = Array.from({ length: v["lanes"]! }, () => undefined);
    const open = (): number[] => tips.flatMap((t, i) => (t === undefined ? [] : [i]));
    for (let n = 0; n < v["commits"]!; n++) {
      const used = open();
      const free = tips.indexOf(undefined);
      const starts = int(random, 0, 99) < v["branch"]!;
      const merges = int(random, 0, 99) < v["merge"]!;
      const from = used.length === 0 ? undefined : used[int(random, 0, used.length - 1)]!;
      const lane = from === undefined ? 0 : starts && free >= 0 ? free : from;
      const id = b.node(`c${n}`, lane * v["lane"]!, (v["commits"]! - 1 - n) * v["row"]!, 12, 12);
      if (from !== undefined) b.link({ node: id }, { node: tips[from]! });
      const others = used.filter((i) => i !== from && i !== lane);
      if (merges && others.length > 0) {
        const other = others[int(random, 0, others.length - 1)]!;
        b.link({ node: id }, { node: tips[other]! });
        // The merge closes the other branch, so its lane is free. The lane 0 is the main branch, and it stays open.
        if (other !== 0) tips[other] = undefined;
      }
      tips[lane] = id;
    }
    return b.graph();
  },
});

/** The dimensions of `small-world`. */
const SMALL_WORLD_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("side", 2, 40, 7, "The number of nodes on one side of the square ring. The ring has four times this number of nodes."),
  count("near", 1, 8, 2, "The number of the next nodes on the ring that each node joins."),
  count("rewire", 0, 100, 10, "The chance that an edge gets a random other end, in percent. The value 0 gives the plain ring."),
  count("gap", 12, 120, 40, "The free space between two nodes, in units."),
]);

/**
 * The family `small-world`: the graph of D. Watts and S. Strogatz, "Collective dynamics of small-world networks", Nature 393, 1998, on a square ring.
 * Each node joins its next nodes on the ring. A few edges get a random other end, so they cross the empty middle.
 */
export const SMALL_WORLD: HighwaysFamily = caseFamily({
  name: "small-world",
  meaning: "A ring of nodes with short edges, and a few random edges across the empty middle.",
  dimensions: SMALL_WORLD_DIMENSIONS,
  generator: "family.small-world",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const side = v["side"]!;
    const n = 4 * side;
    const [w, h] = [64, 32];
    const place = (i: number): [number, number] => {
      const k = i % side;
      return [
        [k, 0],
        [side, k],
        [side - k, side],
        [0, side - k],
      ][Math.floor(i / side)] as [number, number];
    };
    for (let i = 0; i < n; i++) {
      const [x, y] = place(i);
      b.node(`n${i}`, x * (w + v["gap"]!), y * (h + v["gap"]!), w, h);
    }
    for (let k = 1; k <= v["near"]!; k++)
      for (let i = 0; i < n; i++) {
        const to = int(random, 0, 99) < v["rewire"]! ? int(random, 0, n - 1) : (i + k) % n;
        b.link({ node: `n${i}` }, { node: `n${to}` });
      }
    return b.graph();
  },
});

/** The dimensions of `carpet`. */
const CARPET_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("depth", 1, 4, 3, "The number of sizes of boxes. Each size has a third of the side of the size before it, and eight times as many boxes."),
  count("unit", 24, 80, 36, "The side of a cell of the smallest size, in units."),
  count("fill", 20, 90, 60, "The side of a box, in percent of its cell."),
  count("edges", 0, 400, 30, "The number of tries for an edge between two of the smallest boxes."),
  count("reach", 1, 81, 6, "The largest distance between the two ends of an edge, in cells of the smallest size."),
]);

/**
 * The family `carpet`: a ladder of sizes. One box stands in the middle, with eight smaller copies of the board around it, as the carpet of W. Sierpiński.
 * Each step of `depth` keeps the form of the board and gives approximately eight times as many boxes. Thus a sweep of `depth` reads only the size.
 */
export const CARPET: HighwaysFamily = caseFamily({
  name: "carpet",
  meaning: "A ladder of sizes: a box in the middle, and eight smaller copies of the board around it.",
  dimensions: CARPET_DIMENSIONS,
  generator: "family.carpet",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const { depth, unit, fill, reach } = v as { depth: number; unit: number; fill: number; reach: number };
    let side = 1;
    for (let d = 0; d < depth; d++) side *= 3;
    const small: (readonly [number, number])[] = [];
    // A cell has a box when its two digits in base 3 are 1 at one level, and no larger box covers it.
    for (let size = side / 3; size >= 1; size /= 3)
      for (let cy = 1; cy < side / size; cy += 3)
        for (let cx = 1; cx < side / size; cx += 3) {
          let covered = false;
          for (let up = 3; up * size < side; up *= 3) covered ||= Math.floor(cx / up) % 3 === 1 && Math.floor(cy / up) % 3 === 1;
          if (covered) continue;
          const cell = size * unit;
          const box = Math.floor((cell * fill) / 100);
          const pad = Math.floor((cell - box) / 2);
          b.node(`s${size}x${cx}y${cy}`, cx * cell + pad, cy * cell + pad, box, box);
          if (size === 1) small.push([cx, cy]);
        }
    for (let e = 0; e < v["edges"]!; e++) {
      const [x, y] = small[int(random, 0, small.length - 1)]!;
      const near = small.filter(([p, q]) => Math.abs(p - x) <= reach && Math.abs(q - y) <= reach);
      const [p, q] = near[int(random, 0, near.length - 1)]!;
      b.link({ node: `s1x${x}y${y}` }, { node: `s1x${p}y${q}` });
    }
    return b.graph();
  },
});

/** The dimensions of `tile-ladder`. */
const TILE_LADDER_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("tiles", 1, 14, 3, "The number of tiles on each side of the board. The board has the square of this number of tiles."),
  count("links", 0, 6, 2, "The number of edges from a tile to each tile on its right and below it."),
  count("gap", 16, 120, 48, "The free space between two tiles, in units."),
]);

/**
 * The family `tile-ladder`: a ladder of size. Each tile has the same six boxes and the same seven edges, and it joins only the tiles next to it.
 * Thus the largest length of an edge stays the same, and a sweep of `tiles` reads only the size.
 */
export const TILE_LADDER: HighwaysFamily = caseFamily({
  name: "tile-ladder",
  meaning: "A ladder of size: one tile of six boxes again and again, with edges only to the tiles next to it.",
  dimensions: TILE_LADDER_DIMENSIONS,
  generator: "family.tile-ladder",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const n = v["tiles"]!;
    const [w, h, inner] = [64, 32, 32];
    const [tw, th] = [3 * w + 2 * inner + v["gap"]!, 2 * h + inner + v["gap"]!];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let i = 0; i < 6; i++) b.node(`t${x}-${y}b${i}`, x * tw + (i % 3) * (w + inner), y * th + Math.floor(i / 3) * (h + inner), w, h);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const at = (i: number, dx = 0, dy = 0): { node: string } => ({ node: `t${x + dx}-${y + dy}b${i}` });
        for (const [s, t] of [[0, 1], [1, 2], [0, 3], [0, 5], [2, 3], [4, 5], [1, 4]] as const) b.link(at(s), at(t));
        for (let k = 0; k < v["links"]!; k++) {
          const [s, t] = [int(random, 0, 5), int(random, 0, 5)];
          if (x + 1 < n) b.link(at(s), at(t, 1, 0));
          if (y + 1 < n) b.link(at(t), at(s, 0, 1));
        }
      }
    return b.graph();
  },
});

/** The dimensions of `staircase`. */
const STAIRCASE_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("stairs", 2, 16, 5, "The number of staircases of boxes, one behind the other."),
  count("steps", 2, 40, 9, "The number of steps of a staircase. Each step is one box."),
  count("tread", 24, 120, 56, "The width of a step, in units."),
  count("rise", 16, 120, 40, "The height of a step, in units."),
  count("lane", 12, 160, 24, "The free space between the corners of two staircases, in units."),
  count("edges", 0, 200, 20, "The number of tries for an edge between two boxes of one lane, or of two lanes next to each other."),
]);

/**
 * The family `staircase`: staircases of boxes that touch at their corners, one behind the other. The free lane between two staircases goes down at each step.
 * A route with right angles turns two times at each step of the lane. A diagonal line in the same lane has almost no turn.
 */
export const STAIRCASE: HighwaysFamily = caseFamily({
  name: "staircase",
  meaning: "Staircases of boxes: each free lane is diagonal, so a route with right angles turns at each step.",
  dimensions: STAIRCASE_DIMENSIONS,
  generator: "family.staircase",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const [stairs, steps, tread, rise] = [v["stairs"]!, v["steps"]!, v["tread"]!, v["rise"]!];
    const pitch = 2 * tread + v["lane"]!;
    for (let s = 0; s < stairs; s++) for (let i = 0; i < steps; i++) b.node(`s${s}i${i}`, s * pitch + i * tread, i * rise, tread, rise);
    for (let e = 0; e < v["edges"]!; e++) {
      const s = int(random, 0, stairs - 1);
      b.link({ node: `s${s}i${int(random, 0, steps - 1)}` }, { node: `s${Math.min(stairs - 1, s + int(random, 0, 1))}i${int(random, 0, steps - 1)}` });
    }
    return b.graph();
  },
});

/** The dimensions of `reversal`. */
const REVERSAL_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("lines", 2, 60, 12, "The number of edges. The edge of the first box on the left ends at the last box on the right."),
  count("block", 1, 60, 12, "The number of the boxes that change their order together. A value of 1 gives parallel edges with no crossing."),
  count("width", 60, 1200, 320, "The free space between the two columns, in units."),
  count("gap", 4, 80, 16, "The free space between two boxes of a column, in units."),
]);

/**
 * The family `reversal`: two columns of boxes, where the order on the right is the reverse of the order on the left. Each two edges of a block cross in each drawing.
 * With one block of `n` edges, the count of crossings is `n × (n - 1) / 2` at the least.
 */
export const REVERSAL: HighwaysFamily = caseFamily({
  name: "reversal",
  meaning: "Two columns of boxes in reverse order, so each two edges of a block cross.",
  dimensions: REVERSAL_DIMENSIONS,
  generator: "family.reversal",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const [n, block] = [v["lines"]!, v["block"]!];
    for (let i = 0; i < n; i++) {
      b.node(`a${i}`, int(random, 0, 24), i * (28 + v["gap"]!), 72, 28);
      b.node(`z${i}`, 96 + v["width"]! + int(random, 0, 24), i * (28 + v["gap"]!), 72, 28);
    }
    for (let i = 0; i < n; i++) {
      const first = Math.floor(i / block) * block;
      const last = Math.min(n, first + block) - 1;
      b.link({ node: `a${i}` }, { node: `z${first + last - i}` });
    }
    return b.graph();
  },
});

/** The dimensions of `task-plan`. */
const TASK_PLAN_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("tasks", 2, 200, 24, "The number of tasks. Each task is a bar on its own row."),
  count("days", 1, 40, 10, "The largest length of a task, in days."),
  count("needs", 0, 6, 2, "The largest number of earlier tasks that a task waits for."),
  count("window", 1, 60, 8, "The number of the tasks before a task that it can wait for."),
  count("day", 4, 40, 12, "The width of a day, in units."),
  count("gap", 4, 60, 12, "The free space between two rows, in units."),
]);

/**
 * The family `task-plan`: the plan of a project as bars on a time line. A task starts after the end of each task that it waits for.
 * An edge goes from the end of a bar to the start of a later bar, with fixed plugs on the two short sides. The data is made up.
 */
export const TASK_PLAN: HighwaysFamily = caseFamily({
  name: "task-plan",
  meaning: "The plan of a project: one bar for each task, and edges from the end of a bar to the start of a later bar.",
  dimensions: TASK_PLAN_DIMENSIONS,
  generator: "family.task-plan",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const ends: number[] = [];
    const ports = [
      { id: "start", side: "west", along: 0.5 },
      { id: "end", side: "east", along: 0.5 },
    ] as const;
    for (let i = 0; i < v["tasks"]!; i++) {
      const needs = new Set(Array.from({ length: i === 0 ? 0 : int(random, 0, v["needs"]!) }, () => int(random, Math.max(0, i - v["window"]!), i - 1)));
      const start = Math.max(0, ...[...needs].map((n) => ends[n]! + 1)) + int(random, 0, 2);
      const days = int(random, 1, v["days"]!);
      ends.push(start + days);
      b.node(`t${i}`, start * v["day"]!, i * (20 + v["gap"]!), days * v["day"]!, 20, { ports });
      for (const n of needs) b.link({ node: `t${n}`, port: "end" }, { node: `t${i}`, port: "start" });
    }
    return b.graph();
  },
});

/** The dimensions of `snare`. */
const SNARE_DIMENSIONS: readonly CorpusDimension[] = Object.freeze([
  count("cols", 2, 16, 2, "The number of columns of places."),
  count("rows", 2, 16, 6, "The number of rows of places."),
  count("width", 16, 160, 22, "The width of a box, in units."),
  count("height", 16, 160, 109, "The height of a box, in units."),
  count("gapX", 8, 80, 24, "The free space between two columns, in units."),
  count("gapY", 8, 80, 73, "The free space between two rows, in units."),
  count("shift", 0, 50, 4, "The shift of each second row, in percent of the distance between two columns."),
  count("holes", 0, 70, 56, "The share of the places with no box, in percent."),
  count("edges", 1, 120, 59, "The number of tries for an edge between two boxes."),
  count("reach", 1, 16, 2, "The largest distance between the two ends of an edge, in columns and in rows."),
]);

/**
 * The family `snare`: a field of boxes with holes and a wide range of forms. A genetic search over its dimensions chose its defaults, with one row for each evaluation in `scripts/data/family-hard/record.json`.
 * At the defaults, tall thin boxes stand in two columns with a narrow space between them. The routers have an order there that is far from their order on each other family.
 */
export const SNARE: HighwaysFamily = caseFamily({
  name: "snare",
  meaning: "A field of boxes whose form a search chose, so that the routers change their order.",
  dimensions: SNARE_DIMENSIONS,
  generator: "family.snare",
  seeding: SEEDING,
  make: (v, _seed, random) => {
    const b = new Builder();
    const [cols, rows, reach] = [v["cols"]!, v["rows"]!, v["reach"]!];
    const [px, py] = [v["width"]! + v["gapX"]!, v["height"]! + v["gapY"]!];
    const shift = Math.floor((px * v["shift"]!) / 100);
    const kept = choose(random, cols * rows, Math.max(2, cols * rows - Math.floor((cols * rows * v["holes"]!) / 100)));
    for (const i of kept) b.node(`b${i}`, (i % cols) * px + (Math.floor(i / cols) % 2) * shift, Math.floor(i / cols) * py, v["width"]!, v["height"]!);
    for (let e = 0; e < v["edges"]!; e++) {
      const i = kept[int(random, 0, kept.length - 1)]!;
      const near = kept.filter((j) => Math.abs((i % cols) - (j % cols)) <= reach && Math.abs(Math.floor(i / cols) - Math.floor(j / cols)) <= reach);
      b.link({ node: `b${i}` }, { node: `b${near[int(random, 0, near.length - 1)]!}` });
    }
    return b.graph();
  },
});

/** The families of batch 9, from the farthest to the nearest: the order of the record. */
export const BATCH_9: readonly HighwaysFamily[] = Object.freeze([SNARE, TILE_LADDER, CARPET, STAIRCASE, TASK_PLAN, COMMIT_GRAPH, SMALL_WORLD, REVERSAL]);

import type { Box, Point } from "./geom.ts";
import { sightSlack } from "./shadows.ts";

/** The labels of a set of points, and the number of cells that the labeling looked at. */
export interface FreeRegions {
  /** The region of each point. The value 0 tells that the point is in no free cell, so no filter can use it. */
  readonly labels: Int32Array;
  /** The number of cells of the table. */
  readonly cells: number;
  /** The work of the labels: one step for each cell, and one step for each pair of runs that the method compares. */
  readonly steps: number;
}

/** This function sorts the values in place, and gives the distinct values in ascending order. */
function sortedUnique(sorted: Float64Array): Float64Array {
  sorted.sort();
  let n = 0;
  for (const v of sorted) {
    if (n === 0 || v !== sorted[n - 1]) sorted[n++] = v;
  }
  return sorted.subarray(0, n);
}

/** This function counts the values that are at most `v`. */
function rank(sorted: Float64Array, v: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (sorted[mid]! <= v) low = mid + 1;
    else high = mid;
  }
  return low;
}

/**
 * This function labels the free regions of a board, and each point with its region (JOIN-COST).
 * Two points with different labels have no clear sight line, with the padded sight test of `Obstacles`.
 * The reverse is not true: two points with one label can have no clear sight line.
 *
 * The boxes get `pad` and then lose a small slack on each side. Their edges cut the plane into a table of cells, so each cell is free or blocked.
 * The slack is larger than the length that the sight test forgives. So a sight line that the test passes stays out of each reduced box.
 * Free cells that touch are one region, also when they touch at a corner only. A seam between two touching boxes stays open, and a thin box that the test forgives does not block.
 * The function joins runs of free cells, not single cells, so it looks at each cell one time (JOIN-SHADOW).
 * The function gives undefined when the table has more than `limit` cells, or when a box has no finite position.
 */
export function freeRegions(boxes: readonly Box[], pad: number, points: readonly Point[], limit: number): FreeRegions | undefined {
  let extent = 0;
  for (const b of boxes) extent = Math.max(extent, Math.abs(b.x) + b.w + pad, Math.abs(b.y) + b.h + pad);
  if (!Number.isFinite(extent)) return undefined;
  const slack = sightSlack(extent);
  // The reduced boxes: the two x values and the two y values of each box are side by side.
  const xSides = new Float64Array(2 * boxes.length);
  const ySides = new Float64Array(2 * boxes.length);
  let sides = 0;
  for (const b of boxes) {
    const x0 = b.x - pad + slack;
    const y0 = b.y - pad + slack;
    const x1 = b.x + b.w + pad - slack;
    const y1 = b.y + b.h + pad - slack;
    if (x1 <= x0 || y1 <= y0) continue;
    xSides[sides] = x0;
    ySides[sides++] = y0;
    xSides[sides] = x1;
    ySides[sides++] = y1;
  }
  const xs = sortedUnique(xSides.slice(0, sides));
  const ys = sortedUnique(ySides.slice(0, sides));
  const cols = xs.length + 1;
  const rows = ys.length + 1;
  const cells = cols * rows;
  if (cells > limit) return undefined;

  // The value at a cell is the number of boxes on that cell, after the running sums. The cell `c` lies between `xs[c - 1]` and `xs[c]`.
  const width = cols + 1;
  const marks = new Int32Array(width * (rows + 1));
  for (let i = 0; i < sides; i += 2) {
    const c0 = rank(xs, xSides[i]!);
    const c1 = rank(xs, xSides[i + 1]!);
    const r0 = rank(ys, ySides[i]!);
    const r1 = rank(ys, ySides[i + 1]!);
    marks[r0 * width + c0]!++;
    marks[r0 * width + c1]!--;
    marks[r1 * width + c0]!--;
    marks[r1 * width + c1]!++;
  }
  // A run is a row of free cells side by side. The table holds the number of the run of each cell, from 1.
  const runOf = new Int32Array(cells);
  // The first cell, the last cell and the parent of each run. A parent has a lower number, so a root is the first run of its region.
  const from: number[] = [];
  const to: number[] = [];
  const parent: number[] = [];
  const root = (run: number): number => {
    while (parent[run] !== run) run = parent[run] = parent[parent[run]!]!;
    return run;
  };
  let steps = 0;
  // The runs of the row before are from `above` up to `start`.
  let above = 0;
  for (let r = 0; r < rows; r++) {
    const start = from.length;
    let open = false;
    for (let c = 0; c < cols; c++) {
      const at = r * width + c;
      steps++;
      if (c > 0) marks[at]! += marks[at - 1]!;
      if (r > 0) marks[at]! += marks[at - width]!;
      if (c > 0 && r > 0) marks[at]! -= marks[at - width - 1]!;
      if (marks[at] !== 0) {
        open = false;
        continue;
      }
      if (!open) {
        parent.push(from.length);
        from.push(c);
        to.push(c);
        open = true;
      }
      to[to.length - 1] = c;
      runOf[r * cols + c] = from.length;
    }
    // Two runs of neighbour rows touch when they share a column or a corner. The two rows go from left to right together.
    let up = above;
    let run = start;
    while (up < start && run < from.length) {
      steps++;
      if (from[up]! <= to[run]! + 1 && to[up]! >= from[run]! - 1) {
        const a = root(up);
        const b = root(run);
        if (a < b) parent[b] = a;
        else parent[a] = b;
      }
      if (to[up]! < to[run]!) up++;
      else run++;
    }
    above = start;
  }
  // The regions get their numbers in the order of their first cells.
  const region = new Int32Array(from.length + 1);
  let next = 0;
  for (let run = 0; run < from.length; run++) region[run + 1] = parent[run] === run ? ++next : region[root(run) + 1]!;

  const labels = new Int32Array(points.length);
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    labels[i] = region[runOf[rank(ys, p.y) * cols + rank(xs, p.x)]!]!;
  }
  return { labels, cells, steps };
}

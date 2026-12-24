/**
 * The room strategy `seams` (WILD-020): width goes in along a path across the board. The path goes through the most crowded channels and through no box.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import type { Boxed, Gap, RoomLink } from "../index.ts";
import { growthOf, highOf, lowOf, moveRoom, type AxisRoom, type MoveOptions } from "../moves.ts";
import { other } from "../ways.ts";

/** The options of the room strategy `seams`. */
export interface SeamRoomOptions extends MoveOptions {
  /** The width that goes in along one seam. The default is 4. */
  readonly insert?: number;
  /** The most seams of each axis. The default is 50. */
  readonly seams?: number;
  /** The price of one step of a seam to the next line of boxes, in units of width. With a high price, the seams are straight. The default is 0.5. */
  readonly bend?: number;
}

/** The default options of the room strategy `seams`. */
export const SEAM_ROOM_DEFAULTS: Readonly<Required<Pick<SeamRoomOptions, "area" | "insert" | "seams" | "bend">>> = Object.freeze({ area: 1.25, insert: 4, seams: 50, bend: 0.5 });

/** The declarations of the own options of the room strategy `seams` (WILD-020). The other options are the options of `routes`. */
export const SEAM_OWN_SCHEMA: OptionSchema<Required<Pick<SeamRoomOptions, "area" | "insert" | "seams" | "bend">>> = {
  area: { type: "number", min: 1, max: 2, step: 0.05, marks: [1.1, 1.25, 1.5], default: 1.25, describe: "The largest area of the board after the strategy, as a share of its area before." },
  insert: { type: "number", min: 1, max: 16, step: 1, marks: [2, 4, 8], default: 4, describe: "The width that goes in along one seam." },
  seams: { type: "integer", min: 0, max: 200, step: 1, marks: [5, 20, 50], default: 50, describe: "The most seams of each axis." },
  bend: { type: "number", min: 0, max: 16, step: 0.5, marks: [0, 0.5, 4], default: 0.5, describe: "The price of one step of a seam to the next line of boxes, in units of width." },
};

/** The board of the seams of one axis. The bands go across the seam, and the lines are the starts of the boxes. The last line is after all boxes. */
interface SeamBoard {
  /** The height of each band. */
  readonly heights: readonly number[];
  readonly lines: number;
  /** The line of each box, and the bands from `first` to `last` that the box covers. */
  readonly line: readonly number[];
  readonly first: readonly number[];
  readonly last: readonly number[];
  /** With 1, a box covers the line in the band, so no seam goes there. The index is `band × lines + line`. */
  readonly closed: Uint8Array;
  /** With 1, a box starts at the line and covers this band and the band before it. A seam cannot step over it between the two bands. */
  readonly wall: Uint8Array;
}

/** This function gives the distinct values of a list in order. Two values nearer than `snap` are one value. */
function distinct(values: readonly number[], snap: number): number[] {
  const out: number[] = [];
  for (const v of [...values].sort((a, b) => a - b)) if (out.length === 0 || v - out[out.length - 1]! > snap) out.push(v);
  return out;
}

/** This function gives the index of the last value of a sorted list that is at or before `x`, or 0. */
const place = (list: readonly number[], x: number): number => Math.max(0, list.findLastIndex((v) => v <= x));

function seamBoard({ axis, boxes, snap }: AxisRoom): SeamBoard {
  const across = other(axis);
  const starts = distinct(boxes.map((b) => lowOf(b, axis)), snap);
  const cuts = distinct(boxes.flatMap((b) => [lowOf(b, across), highOf(b, across)]), 0);
  const lines = starts.length + 1;
  const bands = Math.max(0, cuts.length - 1);
  const line = boxes.map((b) => place(starts, lowOf(b, axis) + snap));
  const first = boxes.map((b) => place(cuts, lowOf(b, across)));
  const last = boxes.map((b) => place(cuts, highOf(b, across)) - 1);
  const closed = new Uint8Array(bands * lines);
  const wall = new Uint8Array(bands * lines);
  boxes.forEach((b, i) => {
    const end = highOf(b, axis) - snap;
    for (let k = first[i]!; k <= last[i]!; k++) {
      if (k > first[i]!) wall[k * lines + line[i]!] = 1;
      for (let l = line[i]! + 1; l < starts.length && starts[l]! < end; l++) closed[k * lines + l] = 1;
    }
  });
  return { heights: cuts.slice(1).map((c, k) => c - cuts[k]!), lines, line, first, last, closed, wall };
}

/**
 * This function gives the line of the best seam in each band, or `undefined` when no seam has a gain. A dynamic program goes over the bands.
 * A seam gets the gain of each line that it passes, and it pays `bend` for each step to a next line. It cannot step over a box that covers both bands.
 */
function bestSeam(board: SeamBoard, gain: Float64Array, bend: number): number[] | undefined {
  const { lines, closed, wall } = board;
  const bands = board.heights.length;
  if (bands === 0) return undefined;
  const from = new Int32Array(bands * lines);
  let score = new Float64Array(lines);
  for (let k = 0; k < bands; k++) {
    const base = k * lines;
    const next = Float64Array.from(score);
    for (let l = 0; l < lines; l++) from[base + l] = l;
    // The two sweeps carry the best start to the right and to the left, until a wall stops it.
    for (let l = 1; l < lines; l++) {
      if (k === 0 || wall[base + l - 1] || next[l - 1]! - bend <= next[l]!) continue;
      next[l] = next[l - 1]! - bend;
      from[base + l] = from[base + l - 1]!;
    }
    for (let l = lines - 2; l >= 0; l--) {
      if (k === 0 || wall[base + l] || next[l + 1]! - bend <= next[l]!) continue;
      next[l] = next[l + 1]! - bend;
      from[base + l] = from[base + l + 1]!;
    }
    for (let l = 0; l < lines; l++) next[l] = closed[base + l] ? -Infinity : next[l]! + gain[base + l]!;
    score = next;
  }
  // At a tie, the seam farther to the right wins, because it moves fewer boxes.
  let at = lines - 1;
  for (let l = lines - 2; l >= 0; l--) if (score[l]! > score[at]! + 1e-9) at = l;
  if (!(score[at]! > 1e-6)) return undefined;
  const out = new Array<number>(bands).fill(at);
  for (let k = bands - 1; k > 0; k--) out[k - 1] = at = from[k * lines + at]!;
  return out;
}

/**
 * This function gives the moves of the boxes on one axis. Each seam puts in the width `insert`: each box after the seam moves by that width.
 * The gain of a seam is the missing width that it gives to the pairs on its two sides. The seams stop when no pair misses width, or at the limits.
 * No seam goes through a box, so each box is on one side. A box that faces a moved box from behind also moves, so no two boxes go nearer.
 */
export function seamMoves(room: AxisRoom, o: Pick<Required<SeamRoomOptions>, "insert" | "seams" | "bend">): number[] {
  let moves = room.boxes.map(() => 0);
  const board = seamBoard(room);
  const { lines, line, first, last, heights } = board;
  const miss = room.pairs.map((p) => (p.lanes > 0 ? Math.max(0, p.need - p.have) : 0));
  for (let n = 0; n < o.seams; n++) {
    const gain = new Float64Array(heights.length * lines);
    room.pairs.forEach(({ a, b }, r) => {
      if (miss[r]! <= 1e-6) return;
      const [k0, k1] = [Math.max(first[a]!, first[b]!), Math.min(last[a]!, last[b]!)];
      let height = 0;
      for (let k = k0; k <= k1; k++) height += heights[k]!;
      // The gain of the pair is spread over the bands where its two boxes face each other.
      for (let k = k0; k <= k1; k++) for (let l = line[a]! + 1; l <= line[b]!; l++) gain[k * lines + l]! += (Math.min(o.insert, miss[r]!) * heights[k]!) / height;
    });
    const seam = bestSeam(board, gain, o.bend);
    if (!seam) break;
    const after = line.map((l, i) => l >= seam[first[i]!]!);
    const next = moves.map((m, i) => m + (after[i] ? o.insert : 0));
    if (growthOf(room.boxes, room.axis, next) > room.budget + 1e-9) break;
    moves = next;
    room.pairs.forEach(({ a, b }, r) => {
      if (!after[a] && after[b]) miss[r]! -= o.insert;
    });
  }
  return moves;
}

/**
 * This function gives the gaps of the room strategy `seams`. Each axis has its own seams, and each gap has the moves of its own boxes (`Gap.moves`).
 * A seam can end beside the board, so a part of a column can open alone.
 */
export function seamRoom(items: readonly Boxed[], links: readonly RoomLink[], options: SeamRoomOptions = {}): Gap[] {
  const { insert = SEAM_ROOM_DEFAULTS.insert, seams = SEAM_ROOM_DEFAULTS.seams, bend = SEAM_ROOM_DEFAULTS.bend, ...move } = options;
  return moveRoom(items, links, move, (room) => seamMoves(room, { insert, seams, bend }));
}

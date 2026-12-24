/**
 * The river of a merge (EDA-016): the lanes that go from one bundle to the next bundle in the same order shift as one.
 * River routing of a chip gives each wire the shortest way at its distance from the wire before it. Here, all lanes of a river bend about the same two centers.
 * So two lanes next to each other keep their distance, where separate S curves come nearer to each other on their slopes.
 */

/** The shift of one lane, across its leg: the offset before the shift and the offset after it. */
export interface RiverLane {
  readonly from: number;
  readonly to: number;
}

/** The two corners of the shift of one lane. An arc at each corner, with the radius of the corner, gives the S curve. */
export interface RiverShape {
  /** The distance of the first corner along the leg from the start of the river, and the radius of its arc. */
  readonly x1: number;
  readonly r1: number;
  /** The distance of the second corner, and the radius of its arc. */
  readonly x2: number;
  readonly r2: number;
}

const SAME = 1e-6;

/**
 * This function divides the lanes of a merge into rivers: the lanes next to each other that shift to the same side. It gives the indexes of the lanes of each river.
 * A lane with no shift is in no river. Two lanes that change their order cannot go as one river, so a new river starts between them.
 */
export function riversOf(lanes: readonly RiverLane[]): number[][] {
  const order = lanes.map((_, i) => i).sort((i, j) => lanes[i]!.from - lanes[j]!.from || lanes[i]!.to - lanes[j]!.to);
  const out: number[][] = [];
  let side = 0;
  let before: RiverLane | undefined;
  for (const i of order) {
    const lane = lanes[i]!;
    const now = Math.abs(lane.to - lane.from) < SAME ? 0 : Math.sign(lane.to - lane.from);
    const inOrder = before !== undefined && lane.from - before.from > SAME && lane.to - before.to > SAME;
    if (now !== 0 && now === side && inOrder) out.at(-1)!.push(i);
    else if (now !== 0) out.push([i]);
    side = now;
    before = lane;
  }
  return out;
}

/** This function gives half of the width of a river at its wider end. The arc of the inner lane has the radius of the river less this value. */
export function riverHalf(lanes: readonly RiverLane[]): number {
  const width = (key: "from" | "to"): number => Math.max(...lanes.map((l) => l[key])) - Math.min(...lanes.map((l) => l[key]));
  return Math.max(width("from"), width("to")) / 2;
}

/**
 * This function gives the shape of each lane of one river, and the length of the river along the leg. All lanes shift to the same side.
 * The first arcs of all lanes have one center, and the second arcs have one center. `radius` is the radius of the middle of the river, and it is more than `riverHalf`.
 * A lane goes along its first arc, then along the straight line that touches the two arcs, then along its second arc. The length is the least one where each lane has such a line.
 */
export function riverShape(lanes: readonly RiverLane[], radius: number): { readonly length: number; readonly shapes: RiverShape[] } {
  const side = Math.sign(lanes[0]!.to - lanes[0]!.from);
  const middle = (key: "from" | "to"): number => (Math.max(...lanes.map((l) => l[key])) + Math.min(...lanes.map((l) => l[key]))) / 2;
  const [from, to] = [middle("from"), middle("to")];
  // The two centers are `rise` apart across the leg, on the side of the shift.
  const rise = side * (to - from) - 2 * radius;
  const radii = lanes.map((l) => [radius + side * (from - l.from), radius + side * (l.to - to)] as const);
  let length = 0;
  for (const [r1, r2] of radii) {
    const sum = r1 + r2;
    // Two centers with no distance across the leg, or with a rise, give quarter circles. No lane turns by more than a quarter turn.
    length = Math.max(length, rise >= 0 ? sum : Math.sqrt(Math.max(0, sum * sum - rise * rise)));
  }
  const c = Math.sqrt(length * length + rise * rise);
  const shapes = radii.map(([r1, r2]): RiverShape => {
    // The line touches the two circles from two sides. `sin` and `cos` are of its angle with the leg.
    const q = Math.min(1, (r1 + r2) / c);
    const p = Math.sqrt(1 - q * q);
    const sin = (q * length + p * rise) / c;
    const cos = (p * length - q * rise) / c;
    const half = sin / (1 + cos);
    return { x1: r1 * half, r1, x2: length - r2 * half, r2 };
  });
  return { length, shapes };
}

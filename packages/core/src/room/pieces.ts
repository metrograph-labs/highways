/** Two places nearer than this distance are one place. */
export const EPS = 1e-6;

/** A piece of a link: a leg of the link that runs along a gap. */
export interface Piece {
  /** The index of the link. */
  readonly link: number;
  /** The index of the last point of the leg. The leg goes from the point `seg - 1` to the point `seg`. */
  readonly seg: number;
  /** The span of the leg along the gap. */
  readonly lo: number;
  readonly hi: number;
  /** For each end of the leg: its place along the gap, and the side (-1 or 1) across the gap where the link turns. */
  readonly turns: readonly (readonly [number, number])[];
}

/** This function gives the lanes of the rule `stack`. A piece goes one lane past each piece before it in the order that it overlaps. */
export function stackLanes(list: readonly Piece[]): number[] {
  const lane: number[] = [];
  list.forEach((P, i) => {
    let k = 0;
    for (let j = 0; j < i; j++) if (overlaps(list[j]!, P)) k = Math.max(k, lane[j]! + 1);
    lane.push(k);
  });
  return lane;
}

/**
 * This function gives the lanes of the left-edge rule (Hashimoto and Stevens, 1971) for the pieces in lane order.
 * With `constrained`, a piece stays below a later piece that it overlaps when the swap of the two adds crossings (`cost`).
 * These constraints follow the lane order, so they have no cycle. Each pass fills one lane, from the near side.
 * A pass takes the free pieces whose constraints are met, in the order of their start. It puts each piece that does not overlap the last piece of the lane.
 */
export function leftEdgeLanes(list: readonly Piece[], constrained: boolean): number[] {
  const n = list.length;
  const below: number[][] = list.map(() => []);
  const wait = new Array<number>(n).fill(0);
  if (constrained)
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const P = list[i]!;
        const Q = list[j]!;
        if (overlaps(P, Q) && cost(Q, P) > cost(P, Q)) {
          below[i]!.push(j);
          wait[j]!++;
        }
      }
  const byStart = list.map((_, i) => i).sort((a, b) => list[a]!.lo - list[b]!.lo || a - b);
  const lane = new Array<number>(n).fill(-1);
  let placed = 0;
  for (let track = 0; placed < n; track++) {
    const now: number[] = [];
    let end = -Infinity;
    for (const i of byStart) {
      if (lane[i]! >= 0 || wait[i]! > 0 || list[i]!.lo < end - EPS) continue;
      now.push(i);
      end = list[i]!.hi;
    }
    for (const i of now) lane[i] = track;
    for (const i of now) for (const j of below[i]!) wait[j]!--;
    placed += now.length;
  }
  return lane;
}

/** This function gives the largest number of pieces that overlap at one place. Pieces that only touch do not overlap. */
export function density(list: readonly Piece[]): number {
  const events: [number, number][] = [];
  for (const P of list) events.push([P.lo, 1], [P.hi, -1]);
  // At one place, an end comes before a start, so pieces that only touch do not overlap.
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let open = 0;
  let most = 0;
  for (const [, d] of events) {
    open += d;
    most = Math.max(most, open);
  }
  return most;
}

export const overlaps = (P: Piece, Q: Piece): boolean => Math.min(P.hi, Q.hi) - Math.max(P.lo, Q.lo) > EPS;

/**
 * This function counts the crossings when the piece `P` is on the near side of the piece `Q`.
 * A turn of `P` to the far side crosses `Q` when it is inside the span of `Q`. A turn of `Q` to the near side crosses `P` in the same way.
 */
export function cost(P: Piece, Q: Piece): number {
  let c = 0;
  for (const [y, s] of P.turns) if (s > 0 && y > Q.lo + EPS && y < Q.hi - EPS) c++;
  for (const [y, s] of Q.turns) if (s < 0 && y > P.lo + EPS && y < P.hi - EPS) c++;
  return c;
}


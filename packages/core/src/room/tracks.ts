import { cost, density, EPS, leftEdgeLanes, overlaps, type Piece } from "./pieces.ts";

/** One part of a piece: the place along the gap where it starts, and its lane from there on. */
export interface TrackPart {
  readonly from: number;
  readonly lane: number;
}

/** The parts of one piece, from its near end to its far end. A piece with one part has one lane. */
export type TrackWay = readonly TrackPart[];

/** This function gives each piece one part, with its lane. */
export const wholeWays = (list: readonly Piece[], lane: readonly number[]): TrackWay[] => list.map((P, i) => [{ from: P.lo, lane: lane[i]! }]);

/** This function gives the number of lanes that the ways use. */
export const laneCount = (ways: readonly TrackWay[]): number => ways.reduce((m, w) => w.reduce((k, p) => Math.max(k, p.lane + 1), m), 0);

/** This function gives the middle of the widest interval between `lo` and `hi` that holds none of the sorted places. It gives `undefined` when no interval is wide enough. */
function widest(places: readonly number[], lo: number, hi: number): number | undefined {
  let best = 4 * EPS;
  let at: number | undefined;
  let from = lo;
  for (const p of [...places.filter((x) => x > lo && x < hi), hi]) {
    if (p - from > best) [best, at] = [p - from, (p + from) / 2];
    from = p;
  }
  return at;
}

/** This function gives the places along the gap that make `P` stay before `Q`: the turns that cross in the other order. */
function reasons(P: Piece, Q: Piece): number[] {
  const out: number[] = [];
  for (const [y, s] of Q.turns) if (s > 0 && y > P.lo + EPS && y < P.hi - EPS) out.push(y);
  for (const [y, s] of P.turns) if (s < 0 && y > Q.lo + EPS && y < Q.hi - EPS) out.push(y);
  return out;
}

/** This function gives the longest chain of pieces where each piece must stay before the next one. */
function longestChain(list: readonly Piece[]): number[] {
  const n = list.length;
  const depth = new Array<number>(n).fill(1);
  const back = new Array<number>(n).fill(-1);
  let end = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < j; i++) if (depth[i]! >= depth[j]! && overlaps(list[i]!, list[j]!) && cost(list[j]!, list[i]!) > cost(list[i]!, list[j]!)) [depth[j], back[j]] = [depth[i]! + 1, i];
    if (depth[j]! > depth[end]!) end = j;
  }
  const chain: number[] = [];
  for (let i = end; i >= 0; i = back[i]!) chain.push(i);
  return chain.reverse();
}

/**
 * This function gives the lanes of the dogleg rule of channel routing (Deutsch, 1976, idea EDA-005) for the pieces in lane order.
 * The left-edge rule needs more lanes than the density when a chain of order constraints is long. A dogleg splits a piece in the middle of such a chain.
 * Then the two parts of the piece have one constraint each, and the chain is in two pieces.
 * Each step splits the piece of the longest chain that has the most room between its two constraints. The function keeps the splits only when they lower the lanes.
 * Each part of a split piece is `minPart` or longer.
 */
export function doglegWays(list: readonly Piece[], maxJogs: number, minPart: number = 0): TrackWay[] {
  const least = density(list);
  const start = leftEdgeLanes(list, true);
  let best = wholeWays(list, start);
  let lanes = laneCount(best);
  let parts = list.map((piece, of) => ({ piece, of }));
  const jogs = new Array<number>(list.length).fill(0);
  const places = [...new Set(list.flatMap((P) => [P.lo, P.hi]))].sort((a, b) => a - b);
  // Each split breaks one chain. More splits than pieces do not pay.
  for (let step = 0; step < list.length && lanes > least; step++) {
    const pieces = parts.map((p) => p.piece);
    const chain = longestChain(pieces);
    let split: { part: number; at: number; room: number } | undefined;
    for (let k = 1; k < chain.length - 1; k++) {
      const i = chain[k]!;
      if (jogs[parts[i]!.of]! >= maxJogs) continue;
      const P = pieces[i]!;
      const near = reasons(pieces[chain[k - 1]!]!, P);
      const far = reasons(P, pieces[chain[k + 1]!]!);
      const [lo, hi] = Math.max(...near) < Math.min(...far) ? [Math.max(...near), Math.min(...far)] : [Math.max(...far), Math.min(...near)];
      const at = widest(places, Math.max(lo, P.lo + minPart), Math.min(hi, P.hi - minPart));
      if (at !== undefined && hi - lo > (split?.room ?? 0)) split = { part: i, at, room: hi - lo };
    }
    if (split === undefined) break;
    const { part, at } = split;
    const { piece: P, of } = parts[part]!;
    const half = (lo: number, hi: number): Piece => ({ link: P.link, seg: P.seg, lo, hi, turns: P.turns.filter(([y]) => y >= lo - EPS && y <= hi + EPS) });
    parts = [...parts.slice(0, part), { piece: half(P.lo, at), of }, { piece: half(at, P.hi), of }, ...parts.slice(part + 1)];
    jogs[of]!++;
    places.splice(places.findIndex((p) => p > at), 0, at);
    const lane = leftEdgeLanes(parts.map((p) => p.piece), true);
    const n = lane.reduce((m, k) => Math.max(m, k + 1), 0);
    if (n >= lanes) continue;
    lanes = n;
    const ways: TrackPart[][] = list.map(() => []);
    parts.forEach((p, i) => ways[p.of]!.push({ from: p.piece.lo, lane: lane[i]! }));
    best = ways.map((w) => w.sort((a, b) => a.from - b.from).filter((p, i) => i === 0 || p.lane !== w[i - 1]!.lane));
  }
  return best;
}

/**
 * This function gives the lanes of the greedy channel router (Rivest and Fiduccia, 1982, idea EDA-006) for the pieces in lane order.
 * A sweep goes along the gap. At each place, the pieces that end free their lanes, and each piece that starts takes a free lane. The number of lanes is the density, so a lane is always free.
 * A piece takes the free lane with the fewest crossings. When that is not the best place, the pieces between the best place and a free lane can each move one lane.
 * Such a move keeps their order, so it adds no crossing. It must remove more than `jogCost` crossings for each piece that moves.
 *
 * With `spare`, a gap has up to that number of lanes above its density, but no more lanes than the left-edge rule needs. A piece that starts then has more free lanes to take.
 * Each part of a piece that changes its lane is `minPart` or longer.
 */
export function greedyWays(list: readonly Piece[], jogCost: number, spare: number = 0, minPart: number = 0): TrackWay[] {
  const least = density(list);
  const most = spare > 0 ? Math.max(least, Math.min(least + spare, laneCount(wholeWays(list, leftEdgeLanes(list, true))))) : least;
  const held = new Array<number>(most).fill(-1);
  const freed = held.map(() => -Infinity);
  const ways: TrackPart[][] = list.map(() => []);
  const places = [...new Set(list.flatMap((P) => [P.lo, P.hi]))].sort((a, b) => a - b).filter((p, i, all) => i === 0 || p - all[i - 1]! > EPS);
  const starts = list.map((_, i) => i).sort((a, b) => list[a]!.lo - list[b]!.lo || a - b);
  let next = 0;
  let last = -Infinity;
  /** This function tells if a held piece can change its lane before the place `y`: both its parts are long enough. */
  const canMove = (i: number, y: number): boolean => list[i]!.lo < y - EPS && (minPart === 0 || (list[i]!.hi - y >= minPart && last - ways[i]!.at(-1)!.from >= minPart));
  for (const y of places) {
    held.forEach((i, k) => {
      if (i >= 0 && list[i]!.hi <= y + EPS) [held[k], freed[k]] = [-1, y];
    });
    const here: number[] = [];
    while (next < starts.length && list[starts[next]!]!.lo <= y + EPS) here.push(starts[next++]!);
    const moves: { from: number; lane: number }[] = [];
    for (const i of here.sort((a, b) => a - b)) {
      const P = list[i]!;
      // `sum[k]` is the number of crossings when the piece is between the lanes before `k` and the lanes from `k` on.
      const sum = [held.reduce((c, j) => c + (j < 0 ? 0 : cost(P, list[j]!)), 0)];
      held.forEach((j, k) => sum.push(sum[k]! + (j < 0 ? 0 : cost(list[j]!, P) - cost(P, list[j]!))));
      let to = -1;
      let from = -1;
      let value = Infinity;
      for (let f = 0; f < held.length; f++) {
        if (held[f]! >= 0) continue;
        if (sum[f]! < value) [value, to, from] = [sum[f]!, f, f];
        // Only a lane that is free before this place can take a piece that moves before this place.
        if (freed[f]! >= y - EPS) continue;
        for (const dir of [-1, 1]) {
          for (let t = f + dir, n = 1; t >= 0 && t < held.length && held[t]! >= 0 && canMove(held[t]!, y); t += dir, n++) {
            const v = sum[dir < 0 ? t : t + 1]! + n * jogCost;
            if (v < value) [value, to, from] = [v, t, f];
          }
        }
      }
      for (let k = from; k !== to; k += Math.sign(to - from)) {
        const j = held[k + Math.sign(to - from)]!;
        held[k] = j;
        const part = { from: y, lane: k };
        ways[j]!.push(part);
        moves.push(part);
      }
      held[to] = i;
      ways[i]!.push({ from: P.lo, lane: to });
    }
    // The moves of one place stand apart, before the place, in the order that frees each lane for the next move.
    moves.forEach((m, k) => (m.from = last + ((y - last) * (k + 1)) / (moves.length + 1)));
    last = y;
  }
  if (most === least) return ways;
  // A spare lane that no piece takes goes away.
  const used = [...new Set(ways.flatMap((w) => w.map((p) => p.lane)))].sort((a, b) => a - b);
  return ways.map((w) => w.map((p) => ({ from: p.from, lane: used.indexOf(p.lane) })));
}

/** This function gives the lane of a way at a place along the gap. A place where the lane changes has the lane before the change. */
function laneOf(way: TrackWay, y: number): number {
  let lane = way[0]!.lane;
  for (const p of way) if (p.from < y) lane = p.lane;
  return lane;
}

/**
 * This function counts the crossings in one gap when each piece has the lanes of its way.
 * A turn or a lane change crosses each piece that is on its line and that passes its place. Two pieces that overlap in one lane count as one crossing.
 */
export function trackCrossings(list: readonly Piece[], ways: readonly TrackWay[]): number {
  let n = 0;
  list.forEach((P, i) => {
    const way = ways[i]!;
    const lines: [y: number, from: number, to: number][] = P.turns.filter(([, s]) => s !== 0).map(([y, s]) => [y, laneOf(way, y), s * Infinity]);
    for (let k = 1; k < way.length; k++) lines.push([way[k]!.from, way[k - 1]!.lane, way[k]!.lane]);
    list.forEach((Q, j) => {
      if (i === j || !overlaps(P, Q)) return;
      for (const [y, from, to] of lines) {
        if (y <= Q.lo + EPS || y >= Q.hi - EPS) continue;
        const lane = laneOf(ways[j]!, y);
        if (lane > Math.min(from, to) && lane < Math.max(from, to)) n++;
      }
      if (j > i && shared(P, way, Q, ways[j]!)) n++;
    });
  });
  return n;
}

/** This function tells if two pieces run in one lane at the same place. */
function shared(P: Piece, p: TrackWay, Q: Piece, q: TrackWay): boolean {
  return p.some((a, i) =>
    q.some((b, k) => a.lane === b.lane && Math.min(p[i + 1]?.from ?? P.hi, q[k + 1]?.from ?? Q.hi) - Math.max(i === 0 ? P.lo : a.from, k === 0 ? Q.lo : b.from) > EPS),
  );
}

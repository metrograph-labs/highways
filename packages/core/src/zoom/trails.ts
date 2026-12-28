import { dist, type Point } from "../geom.ts";

/** A track in a trail, and the way through it. */
export interface TrailRef {
  readonly track: number;
  readonly reverse: boolean;
}

/** A way over many tracks that goes as straight as it can at each junction. */
export interface Trail {
  readonly refs: readonly TrailRef[];
  readonly points: readonly Point[];
}

const keyOf = (p: Point): string => `${p.x},${p.y}`;

/** One end of a track, with the direction that goes from the end into the track. */
interface End {
  readonly track: number;
  readonly last: boolean;
  readonly dx: number;
  readonly dy: number;
}

function endOf(points: readonly Point[], track: number, last: boolean): End {
  const [a, b] = last ? [points.at(-1)!, points.at(-2)!] : [points[0]!, points[1]!];
  const l = dist(a, b) || 1;
  return { track, last, dx: (b.x - a.x) / l, dy: (b.y - a.y) / l };
}

/**
 * This function joins tracks into trails. Each track is in one trail.
 * At a point with two ends, the trail goes through. At a point with more ends, the straightest pairs go through first.
 * Two ends that leave a junction to one side do not join there, so no trail turns back.
 */
export function trailsOf(tracks: readonly (readonly Point[])[]): Trail[] {
  const meets = new Map<string, End[]>();
  tracks.forEach((points, i) => {
    for (const last of [false, true]) {
      const key = keyOf(last ? points.at(-1)! : points[0]!);
      const ends = meets.get(key);
      const end = endOf(points, i, last);
      if (ends === undefined) meets.set(key, [end]);
      else ends.push(end);
    }
  });
  const slot = (track: number, last: boolean): number => 2 * track + (last ? 1 : 0);
  const next = new Map<number, number>();
  for (const ends of meets.values()) {
    const pairs: { a: End; b: End; turn: number }[] = [];
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
      const [a, b] = [ends[i]!, ends[j]!];
      // The value is -1 for a pair that goes straight through, and 1 for a pair that turns back.
      const turn = a.dx * b.dx + a.dy * b.dy;
      if (a.track !== b.track && (ends.length === 2 || turn < 0)) pairs.push({ a, b, turn });
    }
    pairs.sort((p, q) => p.turn - q.turn);
    for (const { a, b } of pairs) {
      const [s, t] = [slot(a.track, a.last), slot(b.track, b.last)];
      if (next.has(s) || next.has(t)) continue;
      next.set(s, t);
      next.set(t, s);
    }
  }
  const done = new Set<number>();
  const trails: Trail[] = [];
  const walk = (start: number, last: boolean): void => {
    if (done.has(start)) return;
    const refs: TrailRef[] = [];
    const points: Point[] = [];
    let [track, from] = [start, last];
    while (!done.has(track)) {
      done.add(track);
      refs.push({ track, reverse: from });
      const p = from ? [...tracks[track]!].reverse() : tracks[track]!;
      points.push(...(points.length === 0 ? p : p.slice(1)));
      const to = next.get(slot(track, !from));
      if (to === undefined) break;
      [track, from] = [to >> 1, to % 2 === 1];
    }
    trails.push({ refs, points });
  };
  // The first pass starts at the free ends. The second pass finds the closed trails.
  tracks.forEach((_, i) => {
    for (const last of [false, true]) if (!next.has(slot(i, last))) walk(i, last);
  });
  tracks.forEach((_, i) => walk(i, false));
  return trails;
}

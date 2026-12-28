import { dist, type Point } from "../geom.ts";
import { trailsOf } from "./trails.ts";
import type { ZoomTrack } from "./model.ts";

/** A trunk: a way that stands for all the tracks near it, with the ids of their lines. */
export interface Trunk {
  readonly points: readonly Point[];
  readonly lines: readonly string[];
}

/** One point of a trail, with the direction of the trail there. */
interface Sample extends Point {
  readonly dx: number;
  readonly dy: number;
  readonly lines: Set<string>;
}

/** Two directions are side by side when their cosine is at least this value. It is an angle of approximately 37 degrees. */
const SIDE_BY_SIDE = 0.8;
/** The number of samples in the length of one tolerance. */
const SAMPLES = 3;

/** This function puts samples on a trail, `step` apart. Each sample has the lines of its track. */
function sampled(refs: readonly { readonly points: readonly Point[]; readonly lines: readonly string[] }[], step: number): Sample[] {
  const out: Sample[] = [];
  let left = 0;
  let end: Sample | undefined;
  for (const { points, lines } of refs) for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const l = dist(a, b);
    if (l === 0) continue;
    const [dx, dy] = [(b.x - a.x) / l, (b.y - a.y) / l];
    for (; left < l; left += step) out.push({ x: a.x + dx * left, y: a.y + dy * left, dx, dy, lines: new Set(lines) });
    left -= l;
    end = { x: b.x, y: b.y, dx, dy, lines: new Set(lines) };
  }
  if (end !== undefined && out.length > 0 && dist(out.at(-1)!, end) > 0) out.push(end);
  return out;
}

/** A grid of the samples of the trunks, with cells as large as the tolerance. */
class Near {
  readonly #cells = new Map<string, Sample[]>();
  readonly #size: number;
  constructor(size: number) {
    this.#size = size;
  }
  add(s: Sample): void {
    const key = `${Math.floor(s.x / this.#size)},${Math.floor(s.y / this.#size)}`;
    const cell = this.#cells.get(key);
    if (cell === undefined) this.#cells.set(key, [s]);
    else cell.push(s);
  }
  /** This method gives the nearest sample in the tolerance. With `along`, the sample must also have the direction of `s`. */
  find(s: Sample, along: boolean): Sample | undefined {
    const [cx, cy] = [Math.floor(s.x / this.#size), Math.floor(s.y / this.#size)];
    let best: Sample | undefined;
    let far = this.#size;
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) for (const o of this.#cells.get(`${i},${j}`) ?? []) {
      const d = dist(s, o);
      if (d > far || (along && Math.abs(s.dx * o.dx + s.dy * o.dy) < SIDE_BY_SIDE)) continue;
      best = o;
      far = d;
    }
    return best;
  }
}

/** This function changes each stretch of `flags` that has the value `value`, is shorter than `least` and touches no end of the list. */
function dropShort(flags: boolean[], value: boolean, least: number): void {
  for (let i = 0; i < flags.length; ) {
    let j = i;
    while (j < flags.length && flags[j] === flags[i]) j++;
    if (flags[i] === value && i > 0 && j < flags.length && j - i < least) flags.fill(!value, i, j);
    i = j;
  }
}

/**
 * This function merges the tracks that go side by side nearer than `tolerance` into trunks.
 * The trail with the most lines and length comes first and keeps its place. A later trail gives its lines to a trunk where it goes along it.
 * Where the trail leaves the trunk, it is a trunk of its own, and it starts on the trunk. So the parts of the map stay joined.
 */
export function mergeTracks(tracks: readonly Pick<ZoomTrack, "points" | "lines">[], tolerance: number): Trunk[] {
  const step = tolerance / SAMPLES;
  const trails = trailsOf(tracks.map((t) => t.points)).map((t) => {
    const samples = sampled(t.refs.map((r) => ({ lines: tracks[r.track]!.lines, points: r.reverse ? [...tracks[r.track]!.points].reverse() : tracks[r.track]!.points })), step);
    return { samples, weight: samples.reduce((sum, s) => sum + s.lines.size, 0) };
  });
  trails.sort((a, b) => b.weight - a.weight);
  const near = new Near(tolerance);
  const ways: Sample[][] = [];
  for (const { samples } of trails) {
    const covered = samples.map((s) => near.find(s, true) !== undefined);
    // A trail that only crosses a trunk stays, and a small bend out of a trunk does not make a new trunk.
    dropShort(covered, true, 2 * SAMPLES);
    dropShort(covered, false, 2 * SAMPLES);
    const own: Sample[][] = [];
    for (let i = 0; i < samples.length; ) {
      let j = i;
      while (j < samples.length && covered[j] === covered[i]) j++;
      if (covered[i]) {
        for (const s of samples.slice(i, j)) for (const line of s.lines) near.find(s, false)?.lines.add(line);
      } else {
        // The join on the trunk has the direction and the lines of the trail.
        const join = (s: Sample | undefined, like: Sample): Sample[] => {
          const host = s === undefined ? undefined : near.find(s, false);
          return host === undefined ? [] : [{ ...like, x: host.x, y: host.y, lines: new Set(like.lines) }];
        };
        own.push([...join(samples[i - 1], samples[i]!), ...samples.slice(i, j), ...join(samples[j], samples[j - 1]!)]);
      }
      i = j;
    }
    // A trail does not merge with itself, so its samples go into the grid after its last stretch.
    for (const way of own) {
      if (way.length < 2) continue;
      for (const s of way) near.add(s);
      ways.push(way);
    }
  }
  return ways.flatMap(cutByLines);
}

/** This function cuts a trunk where its set of lines changes. Two pieces share the point of the cut. */
function cutByLines(way: readonly Sample[]): Trunk[] {
  const sign = (s: Sample): string => [...s.lines].sort().join(" ");
  const out: Trunk[] = [];
  let start = 0;
  for (let i = 1; i < way.length; i++) {
    if (i < way.length - 1 && sign(way[i]!) === sign(way[start]!)) continue;
    out.push({ points: way.slice(start, i + 1).map((s) => ({ x: s.x, y: s.y })), lines: [...way[start]!.lines].sort() });
    start = i;
  }
  return out;
}

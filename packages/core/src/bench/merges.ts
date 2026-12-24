/**
 * The lane spacing at the merges and the splits (EDA-016). `measureHighways` reads the body of a bundle, from the middle of its first leg to the middle of its last leg.
 * This measure reads the rest: the two halves of a leg where the lanes shift from one bundle to the next.
 */
import type { LaneCurve } from "../curves/highway/index.ts";
import { sampleCurve } from "../curves/index.ts";
import { polylineLength, type Point } from "../geom.ts";
import type { SegmentGraph } from "../segments.ts";
import { SPACING_LIMIT, SPACING_WIDE } from "./curves.ts";
import { ALONG, bundlesOf, nearest, partsAlong, resample } from "./lane-bundles.ts";

/** The spacing of the lanes at the ends of the bundles. An error is the share of the gap that is missing between two lanes next to each other. */
export interface MergeMeasures {
  /** The number of sample points. */
  readonly samples: number;
  /** The number of samples with an error over `SPACING_LIMIT`: the two lanes are too near to each other. */
  readonly near: number;
  /** The number of samples with an error over `SPACING_WIDE`. */
  readonly tight: number;
  /** The samples of the pairs that go on next to each other in the next bundle. The other pairs part at the end. */
  readonly onward: number;
  /** The samples of `onward` with an error over `SPACING_LIMIT`. */
  readonly onwardNear: number;
  /** The mean error and the largest error. */
  readonly mean: number;
  readonly worst: number;
}

/** This function gives the pieces of a lane that can be nearer than `gap` to a part of another lane. A piece farther away gives no error. */
function piecesNear(lane: readonly Point[], part: readonly Point[], gap: number): Point[][] {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of part) [x0, y0, x1, y1] = [Math.min(x0, q.x - gap), Math.min(y0, q.y - gap), Math.max(x1, q.x + gap), Math.max(y1, q.y + gap)];
  const out: Point[][] = [];
  let open = false;
  for (let i = 1; i < lane.length; i++) {
    const [a, b] = [lane[i - 1]!, lane[i]!];
    const inside = Math.max(a.x, b.x) >= x0 && Math.min(a.x, b.x) <= x1 && Math.max(a.y, b.y) >= y0 && Math.min(a.y, b.y) <= y1;
    if (inside && open) out.at(-1)!.push(b);
    else if (inside) out.push([a, b]);
    open = inside;
  }
  return out;
}

/**
 * This function measures the distance between the lanes at the ends of the open bundles.
 * Each sample is on one lane, and it reads the distance to the next lane of its bundle. The error is `max(0, 1 - distance / gap)`.
 * Two lanes that go on together have two gaps: one in this bundle, and one in the next bundle. The smaller gap counts.
 * Thus a pair that goes to a bundle with a smaller gap has no error from that change alone.
 */
export function measureMerges(graph: SegmentGraph, open: ReadonlySet<string>, laneWidth: number, curves: readonly LaneCurve[], maxWidth: number = Infinity): MergeMeasures {
  const bundles = bundlesOf(graph, open, laneWidth, maxWidth);
  const fine = Math.max(1e-3, Math.min(laneWidth, maxWidth) * 0.005);
  const inBundle = new Set(bundles.flatMap((b) => b.edges));
  const sampled = new Map(curves.filter((c) => inBundle.has(c.edge)).map((c) => [c.edge, sampleCurve(c.segments, fine)]));
  /** The gap of each pair of lanes at each end of a bundle, by the place of the end. The smallest gap of the bundles that meet there counts. */
  const gapAt = new Map<string, number>();
  const seen = new Map<string, number>();
  const pairKey = (a: string, b: string, p: Point): string => `${a < b ? `${a}|${b}` : `${b}|${a}`}@${p.x.toFixed(6)},${p.y.toFixed(6)}`;
  for (const b of bundles)
    b.gaps.forEach((gap, k) => {
      for (const p of [b.c[0]!, b.c.at(-1)!]) {
        const key = pairKey(b.edges[k]!, b.edges[k + 1]!, p);
        gapAt.set(key, Math.min(gap, gapAt.get(key) ?? Infinity));
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
    });
  let samples = 0;
  let near = 0;
  let tight = 0;
  let onward = 0;
  let onwardNear = 0;
  let sum = 0;
  let worst = 0;
  for (const b of bundles) {
    const [head, tail] = [polylineLength(b.c.slice(0, 2)), polylineLength(b.c.slice(-2))];
    for (const [end, from, to] of [
      [b.c[0]!, 0, head / 2],
      [b.c.at(-1)!, b.total - tail / 2, b.total],
    ] as const) {
      const parts = b.edges.map((e, k) => partsAlong(sampled.get(e) ?? [], b, b.sign[k]!, from, to, ALONG));
      for (let k = 0; k + 1 < b.edges.length; k++) {
        const key = pairKey(b.edges[k]!, b.edges[k + 1]!, end);
        const gap = gapAt.get(key)!;
        const on = seen.get(key)! > 1;
        for (const [x, y] of [
          [k, k + 1],
          [k + 1, k],
        ] as const) {
          const other = sampled.get(b.edges[y]!) ?? [];
          for (const part of parts[x]!) {
            const close = piecesNear(other, part, gap);
            for (const q of resample(part, b.spacing / 4)) {
              const error = Math.max(0, 1 - Math.min(...close.map((p) => nearest(q, p).d)) / gap);
              samples++;
              sum += error;
              if (on) onward++;
              if (error > SPACING_LIMIT) near++;
              if (on && error > SPACING_LIMIT) onwardNear++;
              if (error > SPACING_WIDE) tight++;
              worst = Math.max(worst, error);
            }
          }
        }
      }
    }
  }
  return { samples, near, tight, onward, onwardNear, mean: samples > 0 ? sum / samples : 0, worst };
}

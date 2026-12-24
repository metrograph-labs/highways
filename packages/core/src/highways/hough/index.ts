import { dist, type Point } from "../../geom.ts";
import type { WayOptions } from "../../ways.ts";
import type { HighwayInput, HighwayPlan } from "../model.ts";
import { linePoint, snapPlan, type SnapLine } from "../snap.ts";
import { edgePlugs } from "../stretches.ts";

/** The options of the highway strategy `hough` (HWY-024 of the note on highways). */
export interface HoughOptions extends Pick<WayOptions, "margin" | "k"> {
  /** The width of the votes in the angle, in degrees. An edge joins a peak within this angle. The default is 8. */
  readonly dTheta: number;
  /** The width of the votes in the offset, in units of the board. An edge joins a peak when its middle is this near to the line. The default is 12. */
  readonly dRho: number;
  /** A peak with fewer edges than this number is not a corridor. The default is 3. */
  readonly minVotes: number;
  /** With `true`, the peaks are only horizontal or vertical lines. The default is `false`. */
  readonly orthogonal: boolean;
}

/** The default options of the strategy `hough`. */
export const HOUGH_DEFAULTS: Readonly<Required<Omit<HoughOptions, "margin" | "k">>> = Object.freeze({ dTheta: 8, dRho: 12, minVotes: 3, orthogonal: false });

/** The line of one edge: its direction angle from 0 to pi, its offset along the normal, its middle and its ends. */
interface EdgeLine {
  readonly edge: string;
  readonly theta: number;
  readonly s: Point;
  readonly t: Point;
  readonly mid: Point;
  readonly len: number;
}

/** A peak of the votes: its angle, its offset and the sum of its votes. */
export interface HoughPeak {
  readonly theta: number;
  readonly rho: number;
  readonly votes: number;
}

const DEG = Math.PI / 180;

/** This function gives the offset of a point from the line through the origin with the direction angle `theta`. */
const offsetOf = (p: Point, theta: number): number => -p.x * Math.sin(theta) + p.y * Math.cos(theta);

/** The projection of one edge on the line of a peak. */
interface Shadow {
  readonly line: EdgeLine;
  /** The least and the largest place on the line. */
  readonly lo: number;
  readonly hi: number;
  /** This value is true when the edge goes along the line. */
  readonly forward: boolean;
}

/** The common span of some projections, and the span without the projection that limits each end. */
interface Span {
  readonly lo: number;
  readonly hi: number;
  /** The index of the first projection that limits the end, and the end without this projection. */
  readonly loAt: number;
  readonly hiAt: number;
  readonly loNext: number;
  readonly hiNext: number;
}

/** This function gives the common span of the projections in one pass. */
function spanOf(list: readonly Shadow[]): Span {
  let [lo, loNext, loAt] = [-Infinity, -Infinity, -1];
  let [hi, hiNext, hiAt] = [Infinity, Infinity, -1];
  list.forEach((s, i) => {
    if (s.lo > lo) [loNext, lo, loAt] = [lo, s.lo, i];
    else if (s.lo > loNext) loNext = s.lo;
    if (s.hi < hi) [hiNext, hi, hiAt] = [hi, s.hi, i];
    else if (s.hi < hiNext) hiNext = s.hi;
  });
  return { lo, hi, loAt, hiAt, loNext, hiNext };
}

/**
 * This function removes projections until the common span has the length `least` or more, or until fewer than `need` projections stay.
 * The projection that limits the span the most leaves first. Of two equal ones, the first leaves.
 */
function widen(list: readonly Shadow[], need: number, least: number): { readonly list: readonly Shadow[]; readonly span: Span } {
  let span = spanOf(list);
  while (list.length >= need && span.hi - span.lo < least) {
    let best = -1;
    let gain = -Infinity;
    for (let i = 0; i < list.length; i++) {
      // Only the projection at an end changes the span when it leaves.
      const g = (i === span.hiAt ? span.hiNext : span.hi) - (i === span.loAt ? span.loNext : span.lo);
      if (g > gain) [gain, best] = [g, i];
    }
    list = list.filter((_, i) => i !== best);
    span = spanOf(list);
  }
  return { list, span };
}

/** This function gives the difference of two direction angles, from 0 to pi / 2. */
function angleGap(a: number, b: number): number {
  const d = Math.abs(a - b) % Math.PI;
  return Math.min(d, Math.PI - d);
}

/**
 * This function gives the peaks of the votes of the lines (Duda and Hart 1972). Each line votes for its angle and its offset, with a weight of its length.
 * A vote spreads as a Gaussian with the widths `dTheta / 2` and `dRho / 2`. The accumulator has bins of 1 degree and of `dRho / 4`.
 * A peak is a bin with a larger sum than each other bin within `dTheta` and `dRho`. The peaks come in the order of their votes.
 */
export function houghPeaks(lines: readonly { theta: number; mid: Point; len: number }[], o: Readonly<Pick<HoughOptions, "dTheta" | "dRho" | "orthogonal">>): HoughPeak[] {
  if (lines.length === 0) return [];
  const thetas = o.orthogonal ? [0, 90] : Array.from({ length: 180 }, (_, i) => i);
  const T = thetas.length;
  const rhoStep = Math.max(1e-6, o.dRho / 4);
  let maxRho = 0;
  for (const l of lines) maxRho = Math.max(maxRho, Math.abs(l.mid.x) + Math.abs(l.mid.y));
  const R = Math.ceil(maxRho / rhoStep) + 4;
  const rows = 2 * R + 1;
  const acc = new Float64Array(T * rows);
  const wTheta = Math.max(1e-6, o.dTheta);
  const sT = wTheta / 2;
  const sR = o.dRho / 2;
  const reachR = Math.ceil(o.dRho / rhoStep);
  for (const l of lines) {
    for (let ti = 0; ti < T; ti++) {
      const gap = angleGap(thetas[ti]! * DEG, l.theta) / DEG;
      if (gap > wTheta) continue;
      const rho = offsetOf(l.mid, thetas[ti]! * DEG);
      const center = Math.round(rho / rhoStep);
      const wt = Math.exp(-(gap * gap) / (2 * sT * sT)) * l.len;
      for (let r = center - reachR; r <= center + reachR; r++) {
        if (r < -R || r > R) continue;
        const dr = r * rhoStep - rho;
        acc[ti * rows + r + R] = acc[ti * rows + r + R]! + wt * Math.exp(-(dr * dr) / (2 * sR * sR));
      }
    }
  }
  const reachT = o.orthogonal ? 0 : Math.ceil(wTheta);
  const peaks: HoughPeak[] = [];
  for (let ti = 0; ti < T; ti++)
    for (let r = 0; r < rows; r++) {
      const v = acc[ti * rows + r]!;
      if (v <= 0) continue;
      let top = true;
      for (let dt = -reachT; dt <= reachT && top; dt++)
        for (let dr = -reachR; dr <= reachR && top; dr++) {
          if (dt === 0 && dr === 0) continue;
          let tj = ti + dt;
          let rj = r - R;
          // The angle wraps at 180 degrees, and the offset changes its sign there.
          if (tj < 0) [tj, rj] = [tj + T, -rj];
          else if (tj >= T) [tj, rj] = [tj - T, -rj];
          rj += dr;
          if (rj < -R || rj > R) continue;
          const w = acc[tj * rows + rj + R]!;
          // A tie goes to the first bin in the order of the accumulator.
          if (w > v || (w === v && tj * rows + rj + R < ti * rows + r)) top = false;
        }
      if (top) peaks.push({ theta: thetas[ti]! * DEG, rho: (r - R) * rhoStep, votes: v });
    }
  peaks.sort((a, b) => b.votes - a.votes || a.theta - b.theta || a.rho - b.rho);
  return peaks;
}

/**
 * This function gives the corridors of the votes (HWY-024). Each edge joins the first peak with an angle within `dTheta` and its middle within `dRho` of the line.
 * The corridor runs over the common span of the projections of its edges on the line. Each edge snaps to the ends of that span.
 * A member that makes the span shorter than four margins leaves, while the peak keeps `minVotes` edges.
 */
export function houghLines(input: HighwayInput, o: Readonly<HoughOptions>): SnapLine[] {
  const margin = o.margin ?? 5;
  const lines: EdgeLine[] = [];
  for (const { edge, ps, pt } of edgePlugs(input.graph)) {
    const s = ps.point;
    const t = pt.point;
    const len = dist(s, t);
    if (len <= 1e-9) continue;
    const theta = (((Math.atan2(t.y - s.y, t.x - s.x) % Math.PI) + Math.PI) % Math.PI);
    lines.push({ edge: edge.id, theta, s, t, mid: { x: (s.x + t.x) / 2, y: (s.y + t.y) / 2 }, len });
  }
  const peaks = houghPeaks(lines, o);
  const taken = new Set<string>();
  const out: SnapLine[] = [];
  const need = Math.max(2, Math.round(o.minVotes));
  for (const [pi, p] of peaks.entries()) {
    const cos = Math.cos(p.theta);
    const sin = Math.sin(p.theta);
    const shadows: Shadow[] = [];
    for (const line of lines) {
      const joins = !taken.has(line.edge) && angleGap(line.theta, p.theta) <= o.dTheta * DEG && Math.abs(-line.mid.x * sin + line.mid.y * cos - p.rho) <= o.dRho;
      if (!joins) continue;
      const from = line.s.x * cos + line.s.y * sin;
      const to = line.t.x * cos + line.t.y * sin;
      shadows.push({ line, lo: Math.min(from, to), hi: Math.max(from, to), forward: from <= to });
    }
    const { list, span } = widen(shadows, need, 4 * margin);
    if (list.length < need || span.hi - span.lo < 4 * margin) continue;
    for (const { line } of list) taken.add(line.edge);
    const a = linePoint(p.theta, p.rho, span.lo);
    const b = linePoint(p.theta, p.rho, span.hi);
    out.push({ key: `p${pi}`, a, b, members: list.map(({ line, forward }) => ({ edge: line.edge, from: forward ? a : b, to: forward ? b : a, at: 0 })) });
  }
  return out;
}

/**
 * This function gives the highways of the Hough votes (HWY-024). The peaks of the votes of the straight lines of the edges are corridors.
 * Each corridor is a spine through the corner graph, and its edges ride it over their common span.
 */
export function houghPlan(input: HighwayInput, o: Readonly<HoughOptions>): HighwayPlan {
  const way = { ...(o.margin === undefined ? {} : { margin: o.margin }), ...(o.k === undefined ? {} : { k: o.k }) };
  return snapPlan(input, houghLines(input, o), { ...way, minSize: Math.max(2, Math.round(o.minVotes)) });
}

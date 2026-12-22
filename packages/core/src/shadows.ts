import type { Box, Point } from "./geom.ts";

/** The length of a segment inside a box that the sight test forgives. This is the default `eps` of `segmentHitsRect`. */
const SIGHT_EPS = 1e-6;

/**
 * This function gives the slack that a reduced box loses on each side, for coordinates up to `extent`.
 * It is larger than the length that the sight test forgives, and larger than the rounding of the coordinates. So a sight line that the test passes stays out of each reduced box.
 */
export function sightSlack(extent: number): number {
  return Math.max(2 * SIGHT_EPS, extent * 1e-12);
}

/**
 * This function gives a number from 0 up to 4 that grows with the angle of a direction. Two opposite directions differ by 2.
 * It needs one division and no arc tangent, and it keeps the order of the angles.
 */
function turnOf(dx: number, dy: number): number {
  const p = dy / (Math.abs(dx) + Math.abs(dy));
  if (dx < 0) return 2 - p;
  return p < 0 ? 4 + p : p;
}

/** The shadow of a box from the eye. It has a range of directions, the chord between the two corners there, and the distance of the farthest corner. */
interface Shadow {
  readonly from: number;
  /** The width of the shadow, in the unit of `turnOf`. It is less than 2. */
  readonly width: number;
  readonly a: Point;
  readonly b: Point;
  readonly far: number;
}

/**
 * The shadows of the boxes from one eye. A point in a shadow has no sight of the eye, so the join of the corner graph skips its sight test.
 *
 * The proof. Each box gets `pad` and loses two times the slack of `sightSlack` on each side. One slack is for the length that the sight test forgives.
 * The other slack is for the rounding of the directions. The chord of a shadow joins two corners of the reduced box, so the chord is in the box.
 * Take a point behind the chord, between its two directions. The segment from the eye to that point crosses the chord.
 * So the segment goes into the reduced box, and the sight test finds the box.
 * The reverse is not true: a point out of each shadow can have no sight, because the caller gives only the boxes that it found.
 *
 * The caller asks for points with a distance that does not go down. A box that is nearer than the point needs no chord test, so its directions merge into one list of intervals.
 */
export class Shadows {
  readonly #eye: Point;
  readonly #pad: number;
  // The shadows of the boxes that are not yet nearer than the point of the last question.
  #open: Shadow[] = [];
  // The merged intervals of the other shadows, in ascending order, from 0 to 4 with no wrap. No two of them touch.
  readonly #starts: number[] = [];
  readonly #ends: number[] = [];

  /** This constructor makes the empty list of the shadows of an eye. The coordinates of the board go up to `extent`. */
  constructor(eye: Point, pad: number, extent: number) {
    this.#eye = eye;
    this.#pad = pad - 2 * sightSlack(extent);
  }

  /** This method adds the shadow of a box. A box with the eye inside it and a box thinner than the slack give no shadow. */
  add(box: Box): void {
    const { x, y } = this.#eye;
    const x0 = box.x - this.#pad;
    const y0 = box.y - this.#pad;
    const x1 = box.x + box.w + this.#pad;
    const y1 = box.y + box.h + this.#pad;
    if (!(x1 > x0 && y1 > y0) || (x >= x0 && x <= x1 && y >= y0 && y <= y1)) return;
    const corners: readonly Point[] = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    const base = turnOf(x0 - x, y0 - y);
    let low = 0;
    let high = 0;
    let a = corners[0]!;
    let b = a;
    let far = 0;
    for (const c of corners) {
      // The box spans less than half a turn, so the turn from the first corner is from -2 to 2.
      const turn = ((turnOf(c.x - x, c.y - y) - base + 6) % 4) - 2;
      if (turn < low) [low, a] = [turn, c];
      if (turn > high) [high, b] = [turn, c];
      const [dx, dy] = [c.x - x, c.y - y];
      // A square root gives the same bits on each platform, and `Math.hypot` does not.
      far = Math.max(far, Math.sqrt(dx * dx + dy * dy));
    }
    this.#open.push({ from: (base + low + 4) % 4, width: high - low, a, b, far });
  }

  /** This method tells if a point at the distance `d` from the eye is in a shadow. The distance does not go down from call to call. */
  hides(q: Point, d: number): boolean {
    const dx = q.x - this.#eye.x;
    const dy = q.y - this.#eye.y;
    if (dx === 0 && dy === 0) return false;
    if (this.#open.some((s) => s.far <= d)) {
      for (const s of this.#open) if (s.far <= d) this.#merge(s);
      this.#open = this.#open.filter((s) => s.far > d);
    }
    const turn = turnOf(dx, dy);
    // The last interval that starts at or before the direction.
    let low = 0;
    let high = this.#starts.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (this.#starts[mid]! <= turn) low = mid + 1;
      else high = mid;
    }
    if (low > 0 && turn <= this.#ends[low - 1]!) return true;
    return this.#open.some((s) => (turn - s.from + 4) % 4 <= s.width && behind(s, this.#eye, q));
  }

  /** This flag is true when the boxes nearer than the last point close the whole circle around the eye. Then no farther point has sight. */
  get closed(): boolean {
    return this.#starts.length === 1 && this.#starts[0] === 0 && this.#ends[0] === 4;
  }

  /** This method puts the directions of a shadow into the merged intervals. A shadow over the direction 0 gives two intervals. */
  #merge(s: Shadow): void {
    const end = s.from + s.width;
    if (end <= 4) this.#insert(s.from, end);
    else {
      this.#insert(s.from, 4);
      this.#insert(0, end - 4);
    }
  }

  #insert(from: number, to: number): void {
    let i = 0;
    while (i < this.#starts.length && this.#ends[i]! < from) i++;
    let j = i;
    while (j < this.#starts.length && this.#starts[j]! <= to) {
      from = Math.min(from, this.#starts[j]!);
      to = Math.max(to, this.#ends[j]!);
      j++;
    }
    this.#starts.splice(i, j - i, from);
    this.#ends.splice(i, j - i, to);
  }
}

/** This function tells if the point `q` is on the other side of the chord of a shadow than the eye. */
function behind(s: Shadow, eye: Point, q: Point): boolean {
  const { a, b } = s;
  const side = (p: Point): number => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const mine = side(eye);
  return mine !== 0 && side(q) * mine < 0;
}

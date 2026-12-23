import type { Box, Point } from "../../geom.ts";

/** The options of the image loss (RULE-027, RULE-029 and RULE-031). */
export interface ImageLossOptions {
  /** The number of cells along the longer side of the image at the first level, from 32 to 512. The default is 128. */
  readonly side: number;
  /** The radius of a drawn line, in cells, from 1 to 4. It is the same at each level, as a line width in screen pixels. The default is 2. */
  readonly kernel: number;
  /** The ink of a cell that costs nothing, from 0 to 8. One line gives the ink 1 at its center. The default is 1.5. */
  readonly cap: number;
  /** The weight of the ink over the cap (RULE-027), from 0 to 8. The default is 1. */
  readonly density: number;
  /** The weight of the ink over the boxes (RULE-027), from 0 to 8. The default is 1. */
  readonly boxInk: number;
  /** The weight of the direction clutter (RULE-029), from 0 to 8. The default is 0. */
  readonly clutter: number;
  /** The radius of the window of the direction clutter, in cells, from 1 to 16. The default is 4. */
  readonly window: number;
  /** The symmetry of the common direction. With 2, only parallel legs have a common direction, as in the record. With 4, legs at right angles have it too. The default is 2. */
  readonly symmetry: number;
  /** The number of zoom levels in the sum (RULE-031), from 1 to 4. Each level draws the board at half the scale of the level before it. The default is 1. */
  readonly levels: number;
}

/** The default options of the image loss: the ink of RULE-027 at one level. */
export const IMAGE_LOSS_DEFAULTS: Readonly<ImageLossOptions> = Object.freeze({ side: 128, kernel: 2, cap: 1.5, density: 1, boxInk: 1, clutter: 0, window: 4, symmetry: 2, levels: 1 });

/** The image loss of a drawing. Each part is a mean over the levels, before its weight. */
export interface ImageLoss {
  /** The weighted sum of the three parts. */
  readonly total: number;
  /** The sum over the cells of the squared ink over the cap (RULE-027). */
  readonly density: number;
  /** The sum of the ink on the cells in the boxes (RULE-027). */
  readonly boxInk: number;
  /** The sum over the cells of the ink with no common direction: `Σ w − ‖Σ w (cos nθ, sin nθ)‖`, with `n` the option `symmetry` (RULE-029). */
  readonly clutter: number;
  /** The largest ink of a cell at the first level. */
  readonly peak: number;
  /** The gradient of `total`: for each polyline, the x part and the y part of each point, one after the other. */
  readonly gradient: readonly Float64Array[];
}

/** The grid of one level: the place of its first cell, the size of a cell and the number of cells. */
interface Frame {
  readonly x: number;
  readonly y: number;
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
}

/** This function tells if the box `outer` holds the other box `inner`. */
const holds = (outer: Box, inner: Box): boolean =>
  outer !== inner && outer.x <= inner.x && outer.y <= inner.y && outer.x + outer.w >= inner.x + inner.w && outer.y + outer.h >= inner.y + inner.h;

/**
 * This function gives `visit` each cell whose center is nearer than `radius` to the leg `a` to `b`.
 * The arguments are the cell, the ink `(1 − d² / r²)²` and the place `t` of the nearest point on the leg. The last two are the vector from the center to that point.
 */
function drawLeg(f: Frame, a: Point, b: Point, radius: number, visit: (cell: number, ink: number, t: number, qx: number, qy: number) => void): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const r2 = radius * radius;
  const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x) - radius - f.x) / f.cell - 0.5));
  const i1 = Math.min(f.cols - 1, Math.floor((Math.max(a.x, b.x) + radius - f.x) / f.cell - 0.5));
  const j0 = Math.max(0, Math.ceil((Math.min(a.y, b.y) - radius - f.y) / f.cell - 0.5));
  const j1 = Math.min(f.rows - 1, Math.floor((Math.max(a.y, b.y) + radius - f.y) / f.cell - 0.5));
  for (let j = j0; j <= j1; j++) {
    const py = f.y + (j + 0.5) * f.cell;
    for (let i = i0; i <= i1; i++) {
      const px = f.x + (i + 0.5) * f.cell;
      const t = l2 > 1e-18 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0;
      const qx = a.x + t * dx - px;
      const qy = a.y + t * dy - py;
      const u = 1 - (qx * qx + qy * qy) / r2;
      if (u > 0) visit(j * f.cols + i, u * u, t, qx, qy);
    }
  }
}

/** This function gives the share of each leg of each polyline: 1 divided by the number of polylines with the same leg. So a shared leg draws one line. */
function legShares(lines: readonly (readonly Point[])[]): number[][] {
  const count = new Map<string, number>();
  const keyOf = (a: Point, b: Point): string => (a.x < b.x || (a.x === b.x && a.y <= b.y) ? `${a.x},${a.y},${b.x},${b.y}` : `${b.x},${b.y},${a.x},${a.y}`);
  const keys = lines.map((l) => l.slice(1).map((b, i) => keyOf(l[i]!, b)));
  for (const list of keys) for (const k of list) count.set(k, (count.get(k) ?? 0) + 1);
  return keys.map((list) => list.map((k) => 1 / count.get(k)!));
}

/** The parts of the loss of one level. The function `levelLoss` adds the gradient to the arrays of the caller. */
interface LevelLoss {
  readonly density: number;
  readonly boxInk: number;
  readonly clutter: number;
  readonly peak: number;
}

/** This function gives the loss of one level, and adds its gradient times `share` to `gradient`. */
function levelLoss(f: Frame, solid: readonly Box[], lines: readonly (readonly Point[])[], shares: readonly (readonly number[])[], o: Readonly<ImageLossOptions>, share: number, gradient: readonly Float64Array[]): LevelLoss {
  const size = f.cols * f.rows;
  const mask = new Uint8Array(size);
  for (const b of solid) {
    const i1 = Math.min(f.cols - 1, Math.floor((b.x + b.w - f.x) / f.cell - 0.5));
    const j1 = Math.min(f.rows - 1, Math.floor((b.y + b.h - f.y) / f.cell - 0.5));
    for (let j = Math.max(0, Math.ceil((b.y - f.y) / f.cell - 0.5)); j <= j1; j++) mask.fill(1, j * f.cols + Math.max(0, Math.ceil((b.x - f.x) / f.cell - 0.5)), Math.max(0, j * f.cols + i1 + 1));
  }

  // The ink of a polyline at a cell is the ink of its darkest leg, so a bend draws no second line.
  const radius = o.kernel * f.cell;
  const ink = new Float64Array(size);
  const own = new Float64Array(size);
  const leg = new Int32Array(size);
  const touched: number[][] = lines.map((line, e) => {
    const cells: number[] = [];
    for (let k = 1; k < line.length; k++)
      drawLeg(f, line[k - 1]!, line[k]!, radius, (c, w) => {
        const v = w * shares[e]![k - 1]!;
        if (own[c] === 0) cells.push(c);
        if (v > own[c]!) {
          own[c] = v;
          leg[c] = k;
        }
      });
    const out: number[] = [];
    for (const c of cells) {
      ink[c]! += own[c]!;
      out.push(c, leg[c]!);
      own[c] = 0;
    }
    return out;
  });
  let density = 0;
  let boxInk = 0;
  let peak = 0;
  // The derivative of the loss by the ink of each cell.
  const slope = new Float64Array(size);
  for (let c = 0; c < size; c++) {
    const v = ink[c]!;
    if (v > peak) peak = v;
    const over = Math.max(0, v - o.cap);
    density += over * over;
    if (mask[c] === 1) boxInk += v;
    slope[c] = share * (2 * o.density * over + (mask[c] === 1 ? o.boxInk : 0));
  }
  // The ink is (1 − d² / r²)², so its derivative by a point of the leg is −4 (1 − d² / r²) / r² × (q − p) × (the share of the point in q).
  const k4 = -4 / (radius * radius);
  lines.forEach((line, e) => {
    const g = gradient[e]!;
    const list = touched[e]!;
    for (let n = 0; n < list.length; n += 2) {
      const c = list[n]!;
      if (slope[c] === 0) continue;
      const k = list[n + 1]!;
      const a = line[k - 1]!;
      const b = line[k]!;
      const px = f.x + ((c % f.cols) + 0.5) * f.cell;
      const py = f.y + (Math.floor(c / f.cols) + 0.5) * f.cell;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const l2 = dx * dx + dy * dy;
      const t = l2 > 1e-18 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0;
      const qx = a.x + t * dx - px;
      const qy = a.y + t * dy - py;
      const m = slope[c]! * shares[e]![k - 1]! * k4 * (1 - (qx * qx + qy * qy) / (radius * radius));
      g[2 * k - 2]! += m * (1 - t) * qx;
      g[2 * k - 1]! += m * (1 - t) * qy;
      g[2 * k]! += m * t * qx;
      g[2 * k + 1]! += m * t * qy;
    }
  });
  if (o.clutter === 0) return { density, boxInk, clutter: 0, peak };

  // The direction of a leg goes in as (cos 2θ, sin 2θ), so the two directions of travel are one direction. The symmetry 4 doubles the angle again.
  const four = o.symmetry >= 4;
  const reach = o.window * f.cell;
  const all = new Float64Array(size);
  const tx = new Float64Array(size);
  const ty = new Float64Array(size);
  const turnOf = (a: Point, b: Point): { readonly dx: number; readonly dy: number; readonly l2: number; readonly cos: number; readonly sin: number } | undefined => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    if (l2 <= 1e-18) return undefined;
    const cos = (dx * dx - dy * dy) / l2;
    const sin = (2 * dx * dy) / l2;
    return four ? { dx, dy, l2, cos: cos * cos - sin * sin, sin: 2 * sin * cos } : { dx, dy, l2, cos, sin };
  };
  lines.forEach((line, e) => {
    for (let k = 1; k < line.length; k++) {
      const d = turnOf(line[k - 1]!, line[k]!);
      if (!d) continue;
      drawLeg(f, line[k - 1]!, line[k]!, reach, (c, w) => {
        const v = w * shares[e]![k - 1]!;
        all[c]! += v;
        tx[c]! += v * d.cos;
        ty[c]! += v * d.sin;
      });
    }
  });
  let clutter = 0;
  // The arrays `tx` and `ty` then hold the unit vector of the common direction.
  for (let c = 0; c < size; c++) {
    if (all[c] === 0) continue;
    const len = Math.sqrt(tx[c]! * tx[c]! + ty[c]! * ty[c]!);
    clutter += Math.max(0, all[c]! - len);
    tx[c] = len > 1e-12 ? tx[c]! / len : 0;
    ty[c] = len > 1e-12 ? ty[c]! / len : 0;
  }
  const r4 = -4 / (reach * reach);
  lines.forEach((line, e) => {
    const g = gradient[e]!;
    for (let k = 1; k < line.length; k++) {
      const d = turnOf(line[k - 1]!, line[k]!);
      if (!d) continue;
      const s = share * o.clutter * shares[e]![k - 1]!;
      let turn = 0;
      drawLeg(f, line[k - 1]!, line[k]!, reach, (c, w, t, qx, qy) => {
        const m = s * (1 - tx[c]! * d.cos - ty[c]! * d.sin) * r4 * Math.sqrt(w);
        g[2 * k - 2]! += m * (1 - t) * qx;
        g[2 * k - 1]! += m * (1 - t) * qy;
        g[2 * k]! += m * t * qx;
        g[2 * k + 1]! += m * t * qy;
        turn += (four ? 4 : 2) * s * w * (tx[c]! * d.sin - ty[c]! * d.cos);
      });
      // The angle θ of the leg has the derivative (−dy, dx) / l² by its last point, and the opposite by its first point.
      g[2 * k - 2]! += (turn * d.dy) / d.l2;
      g[2 * k - 1]! -= (turn * d.dx) / d.l2;
      g[2 * k]! -= (turn * d.dy) / d.l2;
      g[2 * k + 1]! += (turn * d.dx) / d.l2;
    }
  });
  return { density, boxInk, clutter, peak };
}

/** The bounds of a drawing. The image of a loss covers them. */
export interface ImageBounds {
  /** The x coordinate of the left side. */
  readonly x: number;
  /** The y coordinate of the top side. */
  readonly y: number;
  /** The width. */
  readonly w: number;
  /** The height. */
  readonly h: number;
}

/** This function gives the bounds of the boxes and the polylines of a drawing. */
export function imageBounds(boxes: readonly Box[], lines: readonly (readonly Point[])[]): ImageBounds {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (x: number, y: number): void => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  for (const b of boxes) {
    add(b.x, b.y);
    add(b.x + b.w, b.y + b.h);
  }
  for (const l of lines) for (const p of l) add(p.x, p.y);
  return x0 === Infinity ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** This function gives the size of a cell of the first level of the image of `bounds`. */
export function imageCell(bounds: ImageBounds, side: number): number {
  return Math.max(1e-6, bounds.w, bounds.h) / Math.max(1, Math.round(side));
}

/**
 * This function draws the polylines `lines` into a small image, and gives the loss of the image and its gradient by each point (RULE-027, after Li, Lukáč, Gharbi and Ragan-Kelley 2020).
 * The ink of a line at a cell is `(1 − d² / r²)²`, with `d` the distance to the line. It has a derivative at each place, and it is 0 from the radius `r` on.
 * - `density` counts the ink over a cap, and `boxInk` counts the ink in the boxes. A box that holds another box is a frame, and it does not count.
 * - `clutter` counts the ink with no common direction in a window (RULE-029, the direction part of Rosenholtz, Li and Nakano 2007). The ink is the weight of each cell, so an empty cell adds nothing.
 * - With `levels` of 2 or more, the loss is the mean over that number of zoom levels (RULE-031). Each level has half the cells of the level before it, and the same line radius in cells.
 *
 * A leg that `m` polylines share draws one line, so a highway does not count as `m` lines. `bounds` fixes the image, so two drawings of one board can be compared.
 * The function uses only `+`, `−`, `×`, `/` and the square root, so each engine gives the same numbers.
 */
export function imageLoss(boxes: readonly Box[], lines: readonly (readonly Point[])[], options: Partial<ImageLossOptions> = {}, bounds: ImageBounds = imageBounds(boxes, lines)): ImageLoss {
  const o = { ...IMAGE_LOSS_DEFAULTS, ...options };
  const solid = boxes.filter((b) => !boxes.some((c) => holds(b, c)));
  const shares = legShares(lines);
  const gradient = lines.map((l) => new Float64Array(2 * l.length));
  const levels = Math.max(1, Math.round(o.levels));
  const first = imageCell(bounds, o.side);
  const parts: LevelLoss[] = [];
  for (let level = 0; level < levels; level++) {
    const cell = first * 2 ** level;
    const pad = Math.ceil(Math.max(o.kernel, o.clutter === 0 ? 0 : o.window)) * cell;
    const frame: Frame = { x: bounds.x - pad, y: bounds.y - pad, cell, cols: Math.ceil((bounds.w + 2 * pad) / cell), rows: Math.ceil((bounds.h + 2 * pad) / cell) };
    parts.push(levelLoss(frame, solid, lines, shares, o, 1 / levels, gradient));
  }
  const mean = (of: (p: LevelLoss) => number): number => parts.reduce((n, p) => n + of(p), 0) / levels;
  const density = mean((p) => p.density);
  const boxInk = mean((p) => p.boxInk);
  const clutter = mean((p) => p.clutter);
  return { total: o.density * density + o.boxInk * boxInk + o.clutter * clutter, density, boxInk, clutter, peak: parts[0]!.peak, gradient };
}

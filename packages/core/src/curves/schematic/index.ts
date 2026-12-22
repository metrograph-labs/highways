/**
 * The curve `schematic` (EDA-027): the route becomes a path with few directions and few legs, as a line of a metro map.
 * A dynamic program over the points of the route puts each stretch of the route on one line of a permitted direction.
 */
import { dist, type Point } from "../../geom.ts";
import type { OptionSchema } from "../../strategies/options.ts";
import { distinctPoints, type CurveSegment } from "../model.ts";
import type { CurveSpace } from "../space.ts";

/** The number of the directions of a path: 4 are the axes, 6 have a step of 60 degrees, and 8 add the diagonals. */
export type SchematicDirections = "4" | "6" | "8";

/** The values of `SchematicDirections`. */
export const SCHEMATIC_DIRECTIONS: readonly SchematicDirections[] = Object.freeze(["4", "6", "8"]);

/** The options of the curve strategy `schematic`. */
export interface SchematicStrategyOptions {
  /** The number of the directions. The default is `8`. */
  readonly directions?: SchematicDirections;
  /** The largest distance from a point of the route to its line, in units of the board. The default is 16. */
  readonly delta?: number;
  /** With `true`, the path goes through no box that the route avoids. The default is `true`. */
  readonly safe?: boolean;
}

/** The options of `schematicCurve`: the options of the strategy and the context of the route. */
export interface SchematicOptions extends SchematicStrategyOptions {
  /** The boxes that the path must not go through. */
  readonly space?: CurveSpace;
}

/** The defaults of `schematicCurve`. */
export const SCHEMATIC_DEFAULTS: Readonly<Required<SchematicStrategyOptions>> = Object.freeze({ directions: "8", delta: 16, safe: true });

/** The declarations of the options of the curve strategy `schematic` (EDA-027). */
export const SCHEMATIC_SCHEMA: OptionSchema<Required<SchematicStrategyOptions>> = {
  directions: { type: "enum", values: SCHEMATIC_DIRECTIONS, default: "8", describe: "The number of the directions: 4 are the axes, 6 have a step of 60 degrees, and 8 add the diagonals." },
  delta: { type: "number", min: 1, max: 64, step: 1, marks: [4, 8, 16, 32], default: 16, describe: "The largest distance from a point of the route to its line." },
  safe: { type: "boolean", default: true, describe: "The path goes through no box that the route avoids." },
};

const HALF = Math.sqrt(0.5);
const HIGH = Math.sqrt(3) / 2;
/** The unit vectors of the directions, one for each line. A path can follow each of them in the two ways. */
const LINES: Readonly<Record<SchematicDirections, readonly Point[]>> = {
  "4": [{ x: 1, y: 0 }, { x: 0, y: 1 }],
  "6": [{ x: 1, y: 0 }, { x: 0.5, y: HIGH }, { x: -0.5, y: HIGH }],
  "8": [{ x: 1, y: 0 }, { x: HALF, y: HALF }, { x: 0, y: 1 }, { x: -HALF, y: HALF }],
};

/** The most points of a route in the program. The function adds points to long legs up to this count. */
const MOST = 32;

/** This function gives the points of a route with more points on its long legs. Then a leg in no permitted direction can become a stair. */
function stops(p: readonly Point[]): Point[] {
  const len = p.slice(1).map((q, i) => dist(p[i]!, q));
  const total = len.reduce((s, l) => s + l, 0);
  const free = Math.max(0, MOST - p.length);
  const out: Point[] = [p[0]!];
  len.forEach((l, i) => {
    const parts = 1 + Math.floor((free * l) / total);
    for (let k = 1; k <= parts; k++) out.push({ x: p[i]!.x + ((p[i + 1]!.x - p[i]!.x) * k) / parts, y: p[i]!.y + ((p[i + 1]!.y - p[i]!.y) * k) / parts });
  });
  return out;
}

/** One path of the program. It has its last line, the start of the leg on that line, the number of its legs and the sum of its errors. */
interface Path {
  readonly line: number;
  readonly offset: number;
  readonly start: Point;
  readonly legs: number;
  readonly error: number;
  readonly before: Path | undefined;
}

/**
 * This function gives the points of a path with few legs in the permitted directions, or `undefined` when no path is near enough.
 * A leg takes a stretch of the points of the route. Each point of the stretch is at most `delta` from the line of the leg.
 * Two legs in sequence meet at most `delta` from the point that their stretches share. The path keeps the two ends of the route.
 * The program keeps one path for each point and each line: the one with the fewest legs, and then with the least error.
 */
export function schematicPath(points: readonly Point[], directions: SchematicDirections, delta: number): Point[] | undefined {
  const route = distinctPoints(points);
  if (route.length < 2) return [...route];
  const p = stops(route);
  const n = p.length - 1;
  const lines = LINES[directions];
  // The distance of each point from the line through the origin.
  const at = lines.map((u) => p.map((q) => u.x * q.y - u.y * q.x));
  const best: (Path | undefined)[][] = p.map(() => lines.map(() => undefined));
  const point = (line: number, offset: number, other: number, second: number): Point => {
    // The crossing of the lines cross(u, q) = offset and cross(v, q) = second.
    const u = lines[line]!;
    const v = lines[other]!;
    const det = u.x * v.y - u.y * v.x;
    return { x: (v.x * offset - u.x * second) / det, y: (v.y * offset - u.y * second) / det };
  };
  const better = (a: Path, b: Path | undefined): boolean => b === undefined || a.legs < b.legs || (a.legs === b.legs && a.error < b.error - 1e-9);
  for (let j = 1; j <= n; j++) {
    for (let line = 0; line < lines.length; line++) {
      const u = lines[line]!;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = j; i >= 0; i--) {
        lo = Math.min(lo, at[line]![i]!);
        hi = Math.max(hi, at[line]![i]!);
        if (hi - lo > 2 * delta) break;
        if (i === j) continue;
        // The first leg goes through the first point, and the last leg goes through the last point.
        const offsets = i === 0 ? [at[line]![0]!] : j === n ? [at[line]![n]!] : [(lo + hi) / 2];
        for (const offset of offsets) {
          const error = Math.max(hi - offset, offset - lo);
          if (error > delta || (j === n && Math.abs(offset - at[line]![n]!) > 1e-6)) continue;
          if (i === 0) {
            const path: Path = { line, offset, start: p[0]!, legs: 1, error, before: undefined };
            if (better(path, best[j]![line])) best[j]![line] = path;
            continue;
          }
          for (let other = 0; other < lines.length; other++) {
            const before = best[i]![other];
            if (other === line || !before) continue;
            const start = point(other, before.offset, line, offset);
            if (dist(start, p[i]!) > delta) continue;
            // The leg before must go the way of its stretch, not back.
            const w = lines[other]!;
            const forward = (start.x - before.start.x) * w.x + (start.y - before.start.y) * w.y;
            const way = (p[i]!.x - before.start.x) * w.x + (p[i]!.y - before.start.y) * w.y;
            if (forward * way <= 0) continue;
            if (j === n && ((p[n]!.x - start.x) * u.x + (p[n]!.y - start.y) * u.y) * ((p[n]!.x - p[i]!.x) * u.x + (p[n]!.y - p[i]!.y) * u.y) <= 0) continue;
            const path: Path = { line, offset, start, legs: before.legs + 1, error: before.error + error, before };
            if (better(path, best[j]![line])) best[j]![line] = path;
          }
        }
      }
    }
  }
  let end: Path | undefined;
  for (const path of best[n]!) if (path && better(path, end)) end = path;
  if (!end) return undefined;
  const out: Point[] = [p[n]!];
  for (let path: Path | undefined = end; path; path = path.before) out.push(path.start);
  return out.reverse();
}

/**
 * This function draws the curve `schematic`: the path of `schematicPath` as straight legs.
 * When the path goes through a box that the route avoids, the function tries one half and one quarter of `delta`. Then it gives the route as it is.
 * The step sees one route at a time. So the path keeps its side of the boxes, and it can change its side of another route.
 */
export function schematicCurve(points: readonly Point[], options: SchematicOptions = {}): CurveSegment[] {
  const { directions, delta, safe } = { ...SCHEMATIC_DEFAULTS, ...options };
  const route = distinctPoints(points);
  const draw = (p: readonly Point[]): CurveSegment[] => p.map((to, i): CurveSegment => (i === 0 ? { kind: "move", to } : { kind: "line", to }));
  if (route.length < 2) return draw(route);
  for (const share of [1, 0.5, 0.25]) {
    const path = schematicPath(route, directions, delta * share);
    if (path && !(safe && options.space?.addsHit(path, route))) return draw(path);
  }
  return draw(route);
}

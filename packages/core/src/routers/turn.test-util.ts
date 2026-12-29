import type { Result } from "../model.ts";

/** This function gives the mean turn of the routes in half turns, as the read R4 of a screen. */
export function meanTurn({ routes }: Pick<Result, "routes">): number {
  let sum = 0;
  for (const { points } of routes) {
    for (let k = 1; k + 1 < points.length; k++) {
      const [a, b, c] = [points[k - 1]!, points[k]!, points[k + 1]!];
      const [ux, uy, vx, vy] = [b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y];
      sum += Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) / Math.PI;
    }
  }
  return sum / Math.max(1, routes.length);
}

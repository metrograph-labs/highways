import type { Result } from "../model.ts";
import { turnOf } from "../room/bends.ts";

/** This function gives the mean turn of the routes in half turns, as the read R4 of a screen. */
export function meanTurn({ routes }: Pick<Result, "routes">): number {
  let sum = 0;
  for (const { points } of routes) {
    for (let k = 1; k + 1 < points.length; k++) {
      const [a, b, c] = [points[k - 1]!, points[k]!, points[k + 1]!];
      sum += Math.abs(turnOf({ x: b.x - a.x, y: b.y - a.y }, { x: c.x - b.x, y: c.y - b.y })) / Math.PI;
    }
  }
  return sum / Math.max(1, routes.length);
}

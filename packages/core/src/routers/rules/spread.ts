/**
 * The step of CHOMP (RULE-026, after Ratliff and others 2009). The slope of each point spreads along its route, so near points move together.
 */
import type { Variable } from "./terms.ts";

/**
 * This function solves `(I + s L) y = g` along each row of free points, for x and for y. `L` is the second difference of the row, and a point that stays has the value 0.
 * It changes `slopes`. The variables are those of `points`: the x part and then the y part of each free point, in the order of the route.
 * The system is tridiagonal, so the elimination costs one pass forward and one pass back.
 */
export function spreadSlopes(slopes: Float64Array, variables: readonly Variable[], s: number): void {
  const diagonal = 1 + 2 * s;
  let from = 0;
  while (from < variables.length) {
    let to = from + 2;
    while (to < variables.length && variables[to]!.route === variables[from]!.route && variables[to]!.k === variables[to - 2]!.k + 1) to += 2;
    for (const axis of [0, 1]) {
      // The Thomas algorithm: `ratio` holds the upper diagonal after the elimination.
      const ratio: number[] = [];
      let last = 0;
      for (let i = from + axis; i < to; i += 2) {
        const pivot = diagonal - s * (ratio.length > 0 ? -ratio[ratio.length - 1]! : 0);
        last = slopes[i] = (slopes[i]! + s * last) / pivot;
        ratio.push(-s / pivot);
      }
      for (let i = to - 4 + axis, j = ratio.length - 2; j >= 0; i -= 2, j--) slopes[i] = slopes[i]! - ratio[j]! * slopes[i + 2]!;
    }
    from = to;
  }
}

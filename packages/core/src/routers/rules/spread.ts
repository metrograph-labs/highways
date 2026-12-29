/**
 * The step of CHOMP (RULE-026, after Ratliff and others 2009). The slope of each point spreads along its route, so near points move together.
 */
import type { Variable } from "./terms.ts";

/** This function gives the rows of free points: for each route, the places in `variables` of the x part of points that follow each other. A shared bend is in the row of each of its routes. */
function rowsOf(variables: readonly Variable[]): number[][] {
  const places: { readonly route: number; readonly k: number; readonly at: number }[] = [];
  for (let at = 0; at < variables.length; at += 2) {
    const { route, k, copies = [] } = variables[at]!;
    for (const place of [{ route, k }, ...copies]) places.push({ route: place.route, k: place.k, at });
  }
  places.sort((a, b) => a.route - b.route || a.k - b.k);
  const rows: number[][] = [];
  places.forEach((place, i) => {
    const before = places[i - 1];
    if (before !== undefined && before.route === place.route && before.k + 1 === place.k) rows.at(-1)!.push(place.at);
    else rows.push([place.at]);
  });
  return rows;
}

/**
 * This function solves `(I + s L) y = g` along each row of free points, for x and for y. `L` is the second difference of the row, and a point that stays has the value 0.
 * It changes `slopes`. The variables are those of `points` or `bends`: the x part and then the y part of each free point.
 * A shared bend gets the mean of its rows, one for each route. So the spread goes along the whole route, and also through a shared way.
 * The system of a row is tridiagonal, so the elimination costs one pass forward and one pass back.
 */
export function spreadSlopes(slopes: Float64Array, variables: readonly Variable[], s: number): void {
  const diagonal = 1 + 2 * s;
  const sums = new Float64Array(slopes.length);
  const counts = new Uint32Array(slopes.length);
  for (const row of rowsOf(variables)) {
    for (const axis of [0, 1]) {
      // The Thomas algorithm: `ratio` holds the upper diagonal after the elimination.
      const ratio: number[] = [];
      const out: number[] = [];
      for (const at of row) {
        const pivot = diagonal + s * (ratio.at(-1) ?? 0);
        out.push((slopes[at + axis]! + s * (out.at(-1) ?? 0)) / pivot);
        ratio.push(-s / pivot);
      }
      for (let j = row.length - 2; j >= 0; j--) out[j] = out[j]! - ratio[j]! * out[j + 1]!;
      row.forEach((at, j) => {
        sums[at + axis] = sums[at + axis]! + out[j]!;
        counts[at + axis] = counts[at + axis]! + 1;
      });
    }
  }
  for (let i = 0; i < slopes.length; i++) slopes[i] = sums[i]! / counts[i]!;
}

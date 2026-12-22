import type { Edge } from "../model.ts";
import { byCollection } from "../routers/trunks.ts";

/** The option of the group term, which each strategy with the compatibility of FDEB has. */
export interface GroupWeightOptions {
  /**
   * The weight of the groups, from 0 to 1. The compatibility of two edges of two groups gets the factor `1 - groupWeight`.
   * With 0, the groups change nothing. With 1, two edges of two groups do not make a pair. The group is the string `data.collection`.
   * An edge without a group keeps its full compatibility with each edge. The default is 0.
   */
  readonly groupWeight?: number;
}

/** This function gives a weight of the groups between 0 and 1. A missing value, and a value that is not a number, give 0. */
export function groupWeightOf(value: number | undefined): number {
  return value === undefined || Number.isNaN(value) ? 0 : Math.max(0, Math.min(1, value));
}

/**
 * This function gives the factor of the group term for each pair of the edges. It is `1 - groupWeight` for two edges of two groups, and 1 for each other pair.
 * It gives `undefined` for a weight of 0, so a caller without the term does no work.
 */
export function groupFactor(edges: readonly Edge[], groupWeight: number | undefined): ((i: number, j: number) => number) | undefined {
  const factor = 1 - groupWeightOf(groupWeight);
  if (factor === 1) return undefined;
  const keys = edges.map((e) => byCollection(e));
  return (i, j) => (keys[i] !== undefined && keys[j] !== undefined && keys[i] !== keys[j] ? factor : 1);
}

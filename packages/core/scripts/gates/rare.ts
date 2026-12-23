/** This module gives the bound of a rare event that a run did not see (the rule of three). */
import { clopperPearson } from "@mark1russell7/rigor-statistics";

/** The level of the bound. */
export const RARE_LEVEL = 0.95;

/**
 * This function gives the largest rate of an event that `n` inputs with no event do not refute, at the level `RARE_LEVEL`. It is 1 for no input.
 * The bound has one side. For a large `n` it is near `3 / n`, so a rate of 1 in 100 needs 299 inputs with no event.
 */
export function unseenRate(n: number): number {
  // The interval of two sides at the level 2L - 1 has the upper end of one side at the level L.
  return n === 0 ? 1 : clopperPearson(0, n, 2 * RARE_LEVEL - 1).high;
}

/** This function gives the sentence of a rule with no break on `n` inputs. */
export const unseenText = (n: number): string => `No break on ${n} inputs does not show a rate of 0: the rate is below ${(100 * unseenRate(n)).toPrecision(2)}% (level ${RARE_LEVEL}).`;

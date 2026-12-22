// The settings of the second screen of the strategies that the first activation screen found silent: the 15 strategies, their bases and the empty plan `hw:none`.
// The set `moves-v1` holds a board for the own move of each strategy. The boards are small, so the screen takes a few seconds and can run on any computer.
// Start: `pnpm screen --step router --strategy corners --module scripts/screens/silent.ts --set moves-v1 --activation all`.
import { activationBase } from "../../src/bench/screen/exercise.ts";
import { MOVE_BOARDS } from "../../src/bench/screen/moves-set.ts";
import { moves as allMoves, strategies as all } from "./activation.ts";

/** The names of the 15 strategies: each strategy that a board of `MOVE_BOARDS` names. */
export const SILENT: readonly string[] = [...new Set(MOVE_BOARDS.flatMap((b) => b.strategies))];

const known = new Set(all.map((s) => s.name));
const names = new Set([...SILENT, "hw:none"]);
for (const name of names) {
  const base = activationBase(name, known);
  // A set gives the values that the loop adds, so the loop also reads the base of a base.
  if (base !== undefined) names.add(base);
}

/** The strategies of the screen: the silent strategies and each base in their chains. */
export const strategies = all.filter((s) => names.has(s.name));

/** The own move counts of the strategies of the screen. */
export const moves = allMoves;

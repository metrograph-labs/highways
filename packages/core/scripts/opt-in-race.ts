/**
 * The routers that the option `--opt-in` of the benchmark adds to the race.
 * The nightly run of `Bench` gives the word `all`. So a name in `NEXT_OPT_IN` gets its time from CI with no run by hand.
 */
import { OPT_IN_STRATEGIES, UNSCREENED_STRATEGIES } from "../src/strategies/opt-in.ts";
import type { AnyStrategy } from "../src/strategies/model.ts";

/**
 * The next routers of `OPT_IN_STRATEGIES`. Each one has a verdict, and its note on the compare page waits only for a time from CI.
 * A name leaves this list when its router goes on `OPT_IN_STRATEGIES`. A test holds that.
 */
export const NEXT_OPT_IN: readonly string[] = ["angle-cross", "rip-up"];

const routersByName = (list: readonly AnyStrategy[]): Map<string, AnyStrategy> => new Map(list.filter((s) => s.step === "router").map((s) => [s.name, s]));

/**
 * This function gives the routers of the names of `--opt-in`. The word `all` gives each router of `OPT_IN_STRATEGIES`, then each router of `NEXT_OPT_IN`.
 * A name also finds a router of `UNSCREENED_STRATEGIES`. An unknown name is an error.
 */
export function optInRace(names: readonly string[]): AnyStrategy[] {
  const optIn = routersByName(OPT_IN_STRATEGIES);
  const byName = new Map([...routersByName(UNSCREENED_STRATEGIES), ...optIn]);
  const wanted = names.includes("all") ? [...optIn.keys(), ...NEXT_OPT_IN] : names;
  return [...new Set(wanted)].map((name) => {
    const router = byName.get(name);
    if (router === undefined) throw new Error(`There is no opt-in router "${name}". The opt-in routers are ${[...byName.keys()].join(", ")}.`);
    return router;
  });
}

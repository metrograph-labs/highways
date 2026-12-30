// Four ideas from the top of the queue: the ant colony router (NAT-007), the soap films (NAT-025), the routing game (WILD-024) and the slime mold tubes (NAT-001).
// The predictions are in the section "Four ideas from the top of the queue" of `docs/research/CATALOG.md`. They are older than the first run of each strategy.
// Start the routers: `pnpm screen --step router --module scripts/screens/build-w8.ts --export routers --baselines shared,shared-all,corners`.
// Start the trees: `pnpm screen --step highway --module scripts/screens/build-w8.ts --export highways --baselines shared-ways`.
// The base of NAT-001 is the router `shared-all`, so the routes of `physarum` are also a router of this module.
import { branchedPlan } from "../../src/highways/branched/index.ts";
import { physarumStrategy } from "../../src/highways/physarum/index.ts";
import { highwayRouterStrategy } from "../../src/highways/router.ts";
import { SOAP_FILM_DEFAULTS, soapFilmPlan, soapFilmStrategy } from "../../src/highways/soap-film/index.ts";
import { antsStrategy } from "../../src/routers/ants/index.ts";
import { bestResponseStrategy } from "../../src/routers/best-response/index.ts";
import { defineStrategy } from "../../src/strategies/model.ts";

/** This function gives the base of NAT-025: the tree of `branched` with the least length, for one limit of the detour. */
const branchedA0 = (name: string, detour: number) => defineStrategy({ step: "highway", name, describe: "The strategy `branched` with alpha 0, the base of `soap-film`.", defaults: {}, schema: {}, maxNodes: 10_000, run: (input) => branchedPlan(input, { alpha: 0, detour, minSize: 2 }) });
/** This function gives a film with one other limit of the detour. */
const film = (name: string, detour: number) => defineStrategy({ step: "highway", name, describe: "The strategy `soap-film` with an other limit of the detour.", defaults: {}, schema: {}, maxNodes: 10_000, run: (input) => soapFilmPlan(input, { ...SOAP_FILM_DEFAULTS, detour }) });

/** The two routers, and the routes of `physarum`. */
export const routers = [antsStrategy, bestResponseStrategy, highwayRouterStrategy(physarumStrategy)];

/** The strategy `soap-film` and its base, each with the detour limits 1.5 and 3. */
export const highways = [soapFilmStrategy, branchedA0("branched-a0", 1.5), film("soap-film-d3", 3), branchedA0("branched-a0-d3", 3)];

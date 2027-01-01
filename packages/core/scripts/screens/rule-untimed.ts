// The rule routers with no time from CI, in one call of the workflow `Screen`. After that run, each one can go to `OPT_IN_STRATEGIES` with its recorded numbers, as `energy` and `xpbd` did.
// The inputs of the workflow: the step `router`, this file as `module`, `image,image-clutter,image-zoom,stress,multilevel,skeleton,energy-spread,energy-ink,energy-clutter,energy-zoom,xpbd-least,sections-springs` as `strategy`, and `shared` as `baselines`.
// A test reads the list: an unscreened router with an idea of the rules that is not here turns it red.
import { catalogOperators } from "../../src/strategies/unscreened.ts";

export { imageClutter, imageDefault, imageZoom } from "./image.ts";
export { sectionsSprings } from "./physical-operators.ts";
export { energyClutter, energyInk, energySpread, energyZoom, xpbdLeast } from "./rule-solvers.ts";

export const stress = catalogOperators.stress;
export const multilevel = catalogOperators.multilevel;
export const skeleton = catalogOperators.skeleton;

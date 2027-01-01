// The rule routers with no time from CI, in one call of the workflow `Screen`. After that run, each one can go to `OPT_IN_STRATEGIES` with its recorded numbers, as `energy` and `xpbd` did.
// The inputs of the workflow: the step `router`, this file as `module`, `image,image-clutter,image-zoom,stress,multilevel,skeleton,energy-spread,energy-ink,energy-clutter,energy-zoom,xpbd-least,sections-springs` as `strategy`, `shared` as `baselines`, `shared` as `paired` and `180` as `minutes`. For `screen-v3`, give `330` as `minutes`.
// The other settings of the router `rules`, for example the file `torque`, are not here. That router is on the list with the time of its default, and `screens/rules.ts` has its files.
// One run reads one `set`. With `paired`, the run has 5 jobs and their reports, which `rule-times.ts` needs. On `screen-v2`, a job with 5 arms took 25 to 42 minutes, and this job has 13 arms. `screen-v3` has 150 boards and `screen-v2` has 60, so the estimate there is 160 to 270 minutes. A stopped job leaves no report.
// A test reads the list: an unscreened router with an idea of the rules that is not here turns it red.
import { catalogOperators } from "../../src/strategies/unscreened.ts";

export { imageClutter, imageDefault, imageZoom } from "./image.ts";
export { sectionsSprings } from "./physical-operators.ts";
export { energyClutter, energyInk, energySpread, energyZoom, xpbdLeast } from "./rule-solvers.ts";

export const stress = catalogOperators.stress;
export const multilevel = catalogOperators.multilevel;
export const skeleton = catalogOperators.skeleton;

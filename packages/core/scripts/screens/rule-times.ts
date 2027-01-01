// The routers of the paired time of the rule solvers, in one call of the workflow `Screen`: the time parts of the keep rules of RULE-011, RULE-022 and RULE-023.
// The base is `rules-elastic`. The keep rule of `rules-moves` asks for 2 times its time or less, and the rule of `xpbd` asks for half of its time.
// The keep rule of `energy` asks for 2 times the time of `rules-energy` or less, so divide the two ratios.
// The inputs of the workflow: the step `router`, this file as `module`, `rules-moves,rules-energy,energy,xpbd` as `strategy`, `shared` as `baselines` and `rules-elastic` as `paired`. For `screen-v3`, give also `150` as `minutes`: the estimate is 62 to 105 minutes.
export { rulesElastic, rulesEnergy } from "./rules.ts";
export { energy, rulesMoves, xpbd } from "./rule-solvers.ts";

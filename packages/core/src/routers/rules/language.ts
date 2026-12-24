import type { ImageLossOptions } from "../image/loss.ts";

/** What a rule selects: each variable, a variable with other legs, or a variable with its near boxes. `free-crossings` selects the crossings of the legs that a variable turns. `free-image` selects the cells of the image that a variable draws. */
export type RuleSelect = "free" | "free-pairs" | "free-boxes" | "free-crossings" | "free-image";

/**
 * What a solver moves. `legs` moves each free leg along its normal, so the leg keeps its direction.
 * `points` moves each free point in x and in y, so each leg at that point can turn.
 */
export type RuleVariable = "legs" | "points";

/**
 * What happens when the moved routes of a board have more crossings than the first routes.
 * `board` gives back the first routes of the whole board. `routes` sends back one moved route at a time, until the count of the board is at its first value.
 */
export type RuleGuard = "board" | "routes";

/**
 * What a rule measures at each thing that it selects.
 * `hold` keeps a leg near its first place. `spring` shortens the two legs next to a leg. `gap` pushes a leg away from a thing nearer than a distance.
 * `angle` turns a crossing toward a right angle. `direction` turns a leg toward the nearest direction of a field (RULE-004).
 * `image` lowers the loss of the drawn image (RULE-027, RULE-029, RULE-031).
 */
export type RuleTerm = "hold" | "spring" | "gap" | "angle" | "direction" | "image";

/** One rule of the drawing: a selection and a term, with a weight (RULE-036). A rule is data, so a file can hold it. */
export interface Rule {
  readonly select: RuleSelect;
  readonly term: RuleTerm;
  /** The weight of the term in the energy, a number larger than 0. */
  readonly weight: number;
  /** The distance of a term `gap`. The default is the option `clearance` of the solver. */
  readonly distance?: number;
  /**
   * The number of points on each side of a crossing that a term `angle` turns, from 1 to 6 (RULE-049). The default is 1: only the two ends of the leg.
   * Each point farther from the crossing gets half the part of the point before it.
   */
  readonly window?: number;
  /** The number of directions of the field of a term `direction`, from 2 to 16 (RULE-004). The value 4 is orthogonal, and 8 is octilinear. The default is 8. */
  readonly directions?: number;
  /** The options of the loss of a term `image`. The default is `IMAGE_LOSS_DEFAULTS`: the ink over a cap and over the boxes, at one level. */
  readonly image?: Partial<ImageLossOptions>;
}

/** A rule file: the rules that the solver adds into one energy, in this order. */
export interface RuleSet {
  readonly rules: readonly Rule[];
  /** What the solver moves. The default is `legs`. */
  readonly variable?: RuleVariable;
  /** What the solver does when the crossings of the board rise. The default is `board`. */
  readonly guard?: RuleGuard;
}

/** The selections that each term can read. */
const TERM_SELECTS: Readonly<Record<RuleTerm, readonly RuleSelect[]>> = {
  hold: ["free"],
  spring: ["free"],
  gap: ["free-pairs", "free-boxes"],
  angle: ["free-crossings"],
  direction: ["free"],
  image: ["free-image"],
};

/** The range of each option of a term `image`. It is the range that the router `image` declares. */
const IMAGE_RANGES: Readonly<Record<keyof ImageLossOptions, readonly [number, number]>> = {
  side: [32, 512],
  kernel: [1, 4],
  cap: [0, 8],
  density: [0, 8],
  boxInk: [0, 8],
  clutter: [0, 8],
  window: [1, 16],
  symmetry: [2, 4],
  levels: [1, 4],
};

/** This function gives one text for each fault of the options `image` of a rule. */
function imageFaults(rule: Rule, i: number): string[] {
  if (rule.image === undefined) return [];
  if (rule.term !== "image") return [`Rule ${i}: only a term "image" has the options "image".`];
  return Object.entries(rule.image).flatMap(([name, value]) => {
    const range = IMAGE_RANGES[name as keyof ImageLossOptions];
    if (range === undefined) return [`Rule ${i}: the term "image" has no option "${name}".`];
    return typeof value === "number" && value >= range[0] && value <= range[1] ? [] : [`Rule ${i}: the option "${name}" of the term "image" is a number from ${range[0]} to ${range[1]}.`];
  });
}

/** This function gives one text for each fault of a rule file. An empty list tells that the compiler takes the file. */
export function checkRules(set: RuleSet): string[] {
  const faults: string[] = [];
  if (set.variable !== undefined && set.variable !== "legs" && set.variable !== "points") faults.push(`There is no variable "${String(set.variable)}".`);
  if (set.guard !== undefined && set.guard !== "board" && set.guard !== "routes") faults.push(`There is no guard "${String(set.guard)}".`);
  if (set.rules.length === 0) faults.push("A rule file has at least one rule.");
  set.rules.forEach((rule, i) => {
    const selects = TERM_SELECTS[rule.term];
    if (selects === undefined) faults.push(`Rule ${i}: there is no term "${String(rule.term)}".`);
    else if (!selects.includes(rule.select)) faults.push(`Rule ${i}: the term "${rule.term}" does not read the selection "${String(rule.select)}".`);
    if (!Number.isFinite(rule.weight) || rule.weight <= 0) faults.push(`Rule ${i}: the weight is a number larger than 0.`);
    if (rule.distance !== undefined && (rule.term !== "gap" || !Number.isFinite(rule.distance) || rule.distance <= 0)) faults.push(`Rule ${i}: only a term "gap" has a distance, a number larger than 0.`);
    if (rule.directions !== undefined && (rule.term !== "direction" || !Number.isInteger(rule.directions) || rule.directions < 2 || rule.directions > 16)) faults.push(`Rule ${i}: only a term "direction" has directions, an integer from 2 to 16.`);
    if (rule.window !== undefined && (rule.term !== "angle" || !Number.isInteger(rule.window) || rule.window < 1 || rule.window > 6)) faults.push(`Rule ${i}: only a term "angle" has a window, an integer from 1 to 6.`);
    faults.push(...imageFaults(rule, i));
  });
  return faults;
}

/** The rule file of the router `adam`: the energy of RULE-020 as data. */
export const ADAM_RULES: RuleSet = {
  rules: [
    { select: "free", term: "hold", weight: 0.05 },
    { select: "free-pairs", term: "gap", weight: 1 },
    { select: "free-boxes", term: "gap", weight: 4 },
  ],
};

/** The rule file of the elastic band (RULE-001): springs along the route and a push from the boxes. */
export const ELASTIC_RULES: RuleSet = {
  rules: [
    { select: "free", term: "hold", weight: 0.05 },
    { select: "free", term: "spring", weight: 1 },
    { select: "free-boxes", term: "gap", weight: 4 },
  ],
};

/** The rule file of the route-to-route repulsion with a cutoff (RULE-003). */
export const REPULSION_RULES: RuleSet = {
  rules: [
    { select: "free", term: "hold", weight: 0.05 },
    { select: "free-pairs", term: "gap", weight: 1 },
  ],
};

/** The rule file of the energy of RULE-019: length, clearance from routes and boxes, and the crossing angle. */
export const ENERGY_RULES: RuleSet = {
  rules: [
    { select: "free", term: "hold", weight: 0.05 },
    { select: "free", term: "spring", weight: 1 },
    { select: "free-pairs", term: "gap", weight: 1 },
    { select: "free-boxes", term: "gap", weight: 4 },
    { select: "free-crossings", term: "angle", weight: 1 },
  ],
};

/**
 * The rule file of the crossing torque (RULE-049): each crossing turns the free points next to it toward a right angle.
 * The variable is `points`, because a leg that moves along its normal cannot turn. The guard is `routes`, so one bad route does not take the turns of the others.
 */
export const TORQUE_RULES: RuleSet = {
  variable: "points",
  guard: "routes",
  rules: [
    { select: "free", term: "hold", weight: 0.05 },
    { select: "free-boxes", term: "gap", weight: 4 },
    { select: "free-crossings", term: "angle", weight: 1 },
  ],
};

/** The rule file of the image loss as a term of the solver (RULE-027): the ink over a cap and over the boxes. The variable is `points`, as in the router `image`. */
export const IMAGE_RULES: RuleSet = {
  variable: "points",
  guard: "routes",
  rules: [
    { select: "free", term: "hold", weight: 0.05 },
    { select: "free-image", term: "image", weight: 1 },
  ],
};

/**
 * The rule file of the magnetic field (RULE-004): each leg turns toward the nearest of eight directions, as on a transit map.
 * The variable is `points`, because a leg that moves along its normal keeps its direction.
 */
export const MAGNETIC_RULES: RuleSet = {
  variable: "points",
  guard: "routes",
  rules: [
    { select: "free", term: "hold", weight: 0.05 },
    { select: "free-boxes", term: "gap", weight: 4 },
    { select: "free", term: "direction", weight: 1, directions: 8 },
  ],
};

/** The names of the rule files that the option `preset` of the router `rules` takes. */
export type RulePreset = "elastic" | "repulsion" | "adam" | "energy" | "torque" | "image" | "magnetic";

/** The rule files that the option `preset` of the router `rules` names. */
export const RULE_PRESETS: Readonly<Record<RulePreset, RuleSet>> = { elastic: ELASTIC_RULES, repulsion: REPULSION_RULES, adam: ADAM_RULES, energy: ENERGY_RULES, torque: TORQUE_RULES, image: IMAGE_RULES, magnetic: MAGNETIC_RULES };

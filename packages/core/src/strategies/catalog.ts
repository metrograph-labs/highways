import { type CatalogEntry, catalogOptions, NODE_POSITIONS_DIMENSION, type StrategyCatalogSource } from "@mark1russell7/layout-contract";
import { MEMBER_FORMS, portfolioMember, type MemberForm } from "../portfolio/members.ts";
import { listStrategies, STEPS, type AnyStrategy, type Step } from "./model.ts";
import { BASELINE_STRATEGIES, KEYED_STRATEGIES, keyOfStrategy, OPT_IN_STRATEGIES, UNSCREENED_STRATEGIES } from "./opt-in.ts";
import type { AnyOption } from "./options.ts";

/** The sentence of each limit on the count of the nodes. The field `maxNodes` of a strategy stops no call: the callers read it. */
const LIMIT_TEXT = "The strategy has no check of this limit. The benchmarks and the router `portfolio` skip a larger input.";

/** The options that hold a clock, by key. Without a value, no clock runs, so the default claim stays true. */
const CLOCK_NOTES: Readonly<Record<string, string>> = {
  "router/portfolio": "With the option `budgetMs`, a clock stops the pick, so the routes depend on the speed of the machine.",
  "whole/board-portfolio": "With the option `budget`, a clock stops the pick, so the routes depend on the speed of the machine.",
};

/** The reason of a default that is code. The declaration names the same rule in its default, and a catalog cannot hold the code. */
const FUNCTION_DEFAULT = { reason: "function", describe: "The default is the built-in rule that groups the edges by their collection." } as const;

/** The options of a highway strategy that name the plans it starts from or picks from. The option `inner` of `corners` also has the name of a strategy, and it is a mode. */
const PLAN_OPTIONS: ReadonlySet<string> = new Set(["from", "group", "generators", "members", "pool"]);

/** This function gives the texts that an option can hold: the values of an enum, or the values of the items of a list. */
function valuesOf(declaration: AnyOption): readonly unknown[] {
  if (declaration.type === "enum") return declaration.values;
  return declaration.type === "list" && declaration.of?.type === "enum" ? declaration.of.values : [];
}

/**
 * This function tells if a strategy starts other strategies: each strategy of the step `whole`, the router `portfolio` and a plan with a gate.
 * A plan that starts from other plans is one too.
 */
function isComposite(strategy: AnyStrategy, names: ReadonlySet<unknown>): boolean {
  if (strategy.step === "whole" || strategy.name === "portfolio" || strategy.name.includes("+")) return true;
  if (strategy.step !== "highway") return false;
  return Object.entries(strategy.schema ?? {}).some(([key, declaration]) => PLAN_OPTIONS.has(key) && valuesOf(declaration as AnyOption).some((value) => names.has(value)));
}

/** This function gives the owner of the positions of the nodes, at the defaults. A curve strategy gets no node, so it has no owner. */
function positionsOf(step: Step): CatalogEntry["supports"] {
  if (step === "curve") return {};
  return { [NODE_POSITIONS_DIMENSION]: [step === "room" ? "engine" : "host"] };
}

/** This function gives the declarations of the options of a strategy, with its live defaults. */
function optionsOf(strategy: AnyStrategy): Record<string, AnyOption> {
  const defaults = strategy.defaults as Readonly<Record<string, unknown>>;
  const options = catalogOptions(defaults, (strategy.schema ?? {}) as Readonly<Record<string, AnyOption>>, { strategyKey: (value) => keyOfStrategy(value as AnyStrategy) }) as Record<string, AnyOption>;
  for (const [key, value] of Object.entries(defaults)) {
    const declaration = options[key];
    if (typeof value === "function" && declaration !== undefined) options[key] = { ...declaration, noDefault: FUNCTION_DEFAULT };
  }
  return options;
}

/**
 * The step of a member of the router `portfolio` in the catalog. A member is a router with fixed settings, and a caller gets it from `portfolioMember(id)`.
 * A step of its own keeps the member `shared` apart from the router `shared`. It also keeps the members out of the options that offer a router.
 */
export const MEMBER_STEP = "member";

/** This function gives the key of the strategy that a member runs. A member with a gate has no such entry, because a gate after a plan is a new strategy. */
function baseKeyOf(form: MemberForm): string | undefined {
  if (form[0] === "gate") return undefined;
  return form[0] === "highway" || form[0] === "plan" ? `highway/${form[1]}` : `router/${form[0]}`;
}

/** This function gives the entry of each member of the router `portfolio`. Its kind is the kind of the strategy that it runs, and a member with a gate is composite. */
function memberEntries(keyed: readonly CatalogEntry[]): CatalogEntry[] {
  const kinds = new Map(keyed.map((e) => [e.key, e.kind]));
  return Object.entries(MEMBER_FORMS).map(([name, form]): CatalogEntry => {
    const member = portfolioMember(name)!;
    const base = baseKeyOf(form);
    return {
      key: `${MEMBER_STEP}/${name}`,
      id: name,
      step: MEMBER_STEP,
      family: "portfolio",
      kind: (base === undefined ? undefined : kinds.get(base)) ?? "composite",
      describe: member.describe,
      supports: positionsOf(member.step),
      limits: member.maxNodes === undefined ? {} : { nodes: { max: member.maxNodes, describe: LIMIT_TEXT } },
      deterministic: true,
      optIn: true,
      options: optionsOf(member as AnyStrategy),
    };
  });
}

/** This function gives the entry of each strategy that has a key, in the order of the steps. */
function keyedEntries(): CatalogEntry[] {
  const baselines = new Set<AnyStrategy>(BASELINE_STRATEGIES);
  const optIn = new Set<AnyStrategy>([...OPT_IN_STRATEGIES, ...UNSCREENED_STRATEGIES, ...BASELINE_STRATEGIES]);
  return STEPS.flatMap((step) => {
    const strategies = listStrategies(KEYED_STRATEGIES, step) as readonly AnyStrategy[];
    const names = new Set<unknown>(strategies.map((s) => s.name));
    return strategies.map((s): CatalogEntry => {
      const key = keyOfStrategy(s);
      const note = CLOCK_NOTES[key];
      return {
        key,
        id: s.name,
        step,
        family: step,
        kind: isComposite(s, names) ? "composite" : "single",
        describe: s.describe,
        supports: positionsOf(step),
        limits: s.maxNodes === undefined ? {} : { nodes: { max: s.maxNodes, describe: LIMIT_TEXT } },
        deterministic: true,
        ...(note === undefined ? {} : { determinismNote: note }),
        optIn: optIn.has(s),
        ...(baselines.has(s) ? { baseline: true as const } : {}),
        options: optionsOf(s),
      };
    });
  });
}

/** This function gives the entries of the catalog: the strategies with a key, then the members of the router `portfolio`. */
function entriesOf(): CatalogEntry[] {
  const keyed = keyedEntries();
  return [...keyed, ...memberEntries(keyed)];
}

/**
 * The catalog of each strategy that has a key and of each member of the router `portfolio`. An entry has its step, its kind, its options and their defaults.
 * The form is the shared form of `@mark1russell7/layout-contract`.
 * A chooser or a sweep of another package reads it, and imports no strategy.
 *
 * - A member has the step `member`, and `portfolioMember(id)` gives its router. It is no entry of `KEYED_STRATEGIES`, and `strategyOfKey` does not read its key.
 * - A strategy outside `STRATEGIES` has `optIn`. A baseline has `baseline` too, and a chooser does not offer it.
 * - `deterministic` is true for each strategy, and a test runs each one two times and in two processes. `determinismNote` names an option that starts a clock.
 * - `supports.nodePositions` is `engine` for a room strategy, because it moves the boxes. The other strategies keep the boxes of the host at their defaults.
 *   With the option `room`, the strategy `pipeline` moves the boxes too.
 * - An option whose value is a list of names, for example `generators` of `select`, keeps the bare names. They are strategies of the step `highway`.
 *
 * `writeStrategyCatalog` gives the file of the catalog, and the npm package holds this file as `strategy-catalog.json`.
 */
export const strategyCatalog: StrategyCatalogSource = /* @__PURE__ */ Object.freeze({ engine: "highways", strategies: /* @__PURE__ */ entriesOf() });

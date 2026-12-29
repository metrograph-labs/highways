// The settings of the live demo as a link: the board, the pick of each step and the options away from their defaults.
// This module has no DOM, so the tests use it. `index.ts` reads and writes the URL hash with it.
import { FIXTURES, listStrategies, type Registry, type Step, type Strategy } from "@mark1russell7/highways";
import { cleanOptions, type OptionValues } from "./compare-data.ts";
import { demoPickers, type DemoOptions, type DemoPick, type DemoPicker } from "./demo-data.ts";
import { cleanGen, readGen, START_GEN, writeGen, type GenSpec } from "./generated.ts";
import { COMPARE_STRATEGIES } from "./compare-registry.ts";
import { controlOptions, readValue } from "./options.ts";

/** The largest board of the demo, in nodes. A browser routes it in a few seconds. */
export const DEMO_MAX_NODES = 1000;

/** The fixtures of the demo. */
export const DEMO_FIXTURES = FIXTURES.filter((f) => f.nodes <= DEMO_MAX_NODES);

/** The board name of a generated board (CORPUS-GEN). The hash then keeps its family, its seed and its dimensions. */
export const GENERATED = "generated";

/** A step of the demo other than the router. */
export type RuleStep = Exclude<Step, "router">;

/** The settings of the demo that a link keeps. */
export interface DemoSettings {
  readonly fixture: string;
  /** The generated board, when `fixture` is `GENERATED`. */
  readonly gen: GenSpec;
  readonly router: string;
  /** The pick of each step other than the router. An empty string is "none". */
  readonly picks: Readonly<Record<RuleStep, string>>;
  /** The options that differ from their defaults, by step, then by strategy. */
  readonly options: DemoOptions;
}

const isRule = (p: DemoPicker): p is DemoPicker & { readonly step: RuleStep } => p.step !== "router";

/** This function gives the settings of the first drawing: a small fixture, the router `shared`, straight curves and no option. */
export function startSettings(registry: Registry = COMPARE_STRATEGIES): DemoSettings {
  // A step that the demo can skip starts at "none". The curve starts at `straight`, and each other step at its first strategy.
  const picks = demoPickers(registry).filter(isRule).map((p) => [p.step, p.step === "curve" ? "straight" : p.none ? "" : (p.names[0] ?? "")]);
  return { fixture: "small-clustered", gen: START_GEN, router: "shared", picks: Object.fromEntries(picks) as Record<RuleStep, string>, options: {} };
}

/** This function keeps the options that fit their declarations and differ from the defaults, for each step. */
export function cleanDemoOptions(options: DemoOptions, registry: Registry = COMPARE_STRATEGIES): DemoOptions {
  const out: Partial<Record<Step, OptionValues>> = {};
  for (const [step, given] of Object.entries(options) as [Step, OptionValues | undefined][]) {
    const kept = given ? cleanOptions(step, given, registry) : {};
    if (Object.keys(kept).length > 0) out[step] = kept;
  }
  return out;
}

/** This function tells if a hash holds settings. A hash with no `=` is the name of a section, for example `#bench`. */
export const hasSettings = (hash: string): boolean => hash.includes("=");

/**
 * This function reads the settings from a URL hash, for example `#board=mid-fanout&router=sections&router.sections.cap=4`.
 * A name that the page does not have, and a value that does not fit its option, get the default. A hash with `family` and no `board` is a generated board.
 */
export function parseSettings(hash: string, registry: Registry = COMPARE_STRATEGIES): DemoSettings {
  const start = startSettings(registry);
  if (!hasSettings(hash)) return start;
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const gen = readGen(params);
  const board = params.get("board") ?? (gen ? GENERATED : start.fixture);
  const fixture = board === GENERATED || DEMO_FIXTURES.some((f) => f.name === board) ? board : start.fixture;
  const picks: Record<RuleStep, string> = { ...start.picks };
  let router = start.router;
  for (const p of demoPickers(registry)) {
    const name = params.get(p.step);
    if (name === null || !p.names.includes(name)) continue;
    if (isRule(p)) picks[p.step] = name;
    else router = name;
  }
  // Each key of an option names its step, because two steps can have a strategy with the same name.
  const options: Partial<Record<Step, Record<string, Record<string, number | boolean | string>>>> = {};
  for (const { step } of demoPickers(registry))
    for (const strategy of listStrategies(registry, step) as readonly Strategy<Step, object>[])
      for (const o of controlOptions(strategy)) {
        const text = params.get(`${step}.${strategy.name}.${o.key}`);
        const v = text === null ? undefined : readValue(text, o.declaration);
        if (v !== undefined) ((options[step] ??= {})[strategy.name] ??= {})[o.key] = v;
      }
  return { fixture, gen: gen ?? START_GEN, router, picks, options: cleanDemoOptions(options, registry) };
}

/** This function gives the options of the strategies that act: the router and the pick of each other step. */
function actingOptions(s: Pick<DemoSettings, "router" | "picks" | "options">, registry: Registry): DemoOptions {
  const out: Partial<Record<Step, OptionValues>> = {};
  for (const [step, strategies] of Object.entries(cleanDemoOptions(s.options, registry)) as [Step, OptionValues][]) {
    const name = step === "router" ? s.router : s.picks[step];
    if (strategies[name]) out[step] = { [name]: strategies[name] };
  }
  return out;
}

/**
 * This function writes the settings as a URL hash. The hash holds only the settings that differ from the first drawing.
 * It keeps the options of the strategies that act, so an option of a strategy that the visitor left does not grow the link.
 * It gives an empty text for the settings of the first drawing.
 */
export function formatSettings(s: DemoSettings, registry: Registry = COMPARE_STRATEGIES): string {
  const start = startSettings(registry);
  const params = new URLSearchParams();
  if (s.fixture !== start.fixture) params.set("board", s.fixture);
  if (s.fixture === GENERATED) writeGen(cleanGen(s.gen), params);
  if (s.router !== start.router) params.set("router", s.router);
  for (const [step, name] of Object.entries(s.picks) as [RuleStep, string][]) if (name !== start.picks[step]) params.set(step, name);
  for (const [step, strategies] of Object.entries(actingOptions(s, registry)))
    for (const [name, values] of Object.entries(strategies)) for (const [key, v] of Object.entries(values)) params.set(`${step}.${name}.${key}`, String(v));
  const text = params.toString();
  return text === "" ? "" : `#${text}`;
}

/** This function gives the pick of the settings for the worker. A pick of "none" and the options of a strategy that does not act stay out. */
export function pickOfSettings(s: Pick<DemoSettings, "router" | "picks" | "options">, registry: Registry = COMPARE_STRATEGIES): DemoPick {
  const { highway, group, plugs, levels, room, whole } = s.picks;
  return {
    router: s.router,
    ...(highway ? { highway } : {}),
    ...(group ? { group } : {}),
    ...(plugs ? { plugs } : {}),
    ...(levels ? { levels } : {}),
    ...(room ? { room } : {}),
    ...(whole ? { whole } : {}),
    // The curve changes only the drawing. So its options stay out of the request, and a change of the curve routes nothing.
    options: Object.fromEntries(Object.entries(actingOptions(s, registry)).filter(([step]) => step !== "curve")) as DemoOptions,
  };
}

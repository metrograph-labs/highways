// The registry of the pages with no code of a strategy. The build of the pages puts it in place of `compare-registry.ts`.
// This module runs at build time, in `vite.config.ts`. No page imports it.
import { listStrategies, STEPS, type AnyStrategy, type Registry } from "@mark1russell7/highways";

/** The end of the path of the module that the build replaces. */
export const REGISTRY_MODULE = "/compare-registry.ts";

/** This function tells if a value is a strategy, for example the default of an option of the type `strategy`. */
const isStrategy = (v: object): v is AnyStrategy => "step" in v && "name" in v && "run" in v;

/**
 * This function writes a value as JavaScript source. It keeps `undefined` and `Infinity`, which JSON does not have.
 * A function becomes the name `rule`, and a strategy keeps only its step and its name. The pages show only these two facts of them.
 */
export function sourceOf(value: unknown): string {
  if (typeof value === "function") return "rule";
  if (typeof value === "number") return Object.is(value, -0) ? "-0" : String(value);
  if (value === undefined) return "undefined";
  if (typeof value !== "object" || value === null) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(sourceOf).join(",")}]`;
  const kept = isStrategy(value) ? { step: value.step, name: value.name } : value;
  return `{${Object.entries(kept).map(([k, v]) => `${JSON.stringify(k)}:${sourceOf(v)}`).join(",")}}`;
}

/**
 * This function writes the module of the pages: the registry with the name, the description, the defaults, the options and the limit of each strategy.
 * The method `run` of each strategy throws an error, because only a worker runs a strategy.
 */
export function registrySource(registry: Registry): string {
  const steps = STEPS.map((step) => {
    const list = (listStrategies(registry, step) as readonly AnyStrategy[]).map(({ run: _, ...facts }) => `face(${sourceOf(facts)})`);
    return `${step}:[${list.join(",")}]`;
  });
  return `const rule = () => { throw new Error("A page has no code of a rule. A worker runs it."); };
const face = (facts) => ({ ...facts, run() { throw new Error("A page has no code of the strategy " + facts.name + ". A worker runs it."); } });
export const COMPARE_STRATEGIES = /* @__PURE__ */ Object.freeze({${steps.join(",")}});
`;
}

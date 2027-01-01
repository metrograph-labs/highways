// The site has no schema of its own for a strategy. Each option of a page is the declaration in the strategy catalog of the core.
import { readdirSync, readFileSync } from "node:fs";
import { keyOfStrategy, listStrategies, STEPS, strategyCatalog, type AnyOption, type AnyStrategy } from "@mark1russell7/highways";
import { describe, expect, it } from "vitest";
import { COMPARE_STRATEGIES } from "./compare-registry.ts";
import { controlOptions, isControl, textOptions, type ControlEntry } from "./options.ts";

const shown = STEPS.flatMap((step) => listStrategies(COMPARE_STRATEGIES, step) as readonly AnyStrategy[]);
const entries = new Map(strategyCatalog.strategies.map((e) => [e.key, e]));

/** The declaration without its default. A strategy can hold a default as code, and the catalog then holds the reason. */
const shape = (declaration: AnyOption): object => {
  const { default: _default, noDefault: _none, ...rest } = declaration as AnyOption & { readonly noDefault?: unknown };
  return rest;
};

/** This function gives each difference between the options of a page and the record of the strategy in the catalog. */
function differences(s: AnyStrategy, controls: readonly ControlEntry[]): string[] {
  const key = keyOfStrategy(s);
  const options = entries.get(key)?.options;
  if (options === undefined) return [`${key} has no record`];
  const out: string[] = [];
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  const names = [...controls.map((c) => c.key), ...textOptions(s).map((t) => t.key)];
  if (!same([...names].sort(), Object.keys(options).sort())) out.push(`${key} has other options`);
  for (const c of controls) {
    const record = options[c.key] as AnyOption | undefined;
    if (record === undefined || !isControl(record) || !same(shape(c.declaration), shape(record))) out.push(`${key}.${c.key} has another declaration`);
    else if (record.default !== undefined && !Object.is(c.value, record.default)) out.push(`${key}.${c.key} has another default`);
  }
  for (const t of textOptions(s)) if (options[t.key]?.describe !== t.describe) out.push(`${key}.${t.key} has another text`);
  return out;
}

/** The types of an option in the catalog, for example `integer`. */
const TYPES = [...new Set(strategyCatalog.strategies.flatMap((e) => Object.values(e.options).map((o) => o.type)))];
/** A strategy or a schema of options has one of these names where a module declares it. */
const NAMES = /\b(?:defineStrategy|OptionSchema|checkSchema)\b/u;
/** An option is an object with a type of the catalog, for example `{ type: "integer", min: 1 }`. A union of types, as in a type alias, has `|` after the text. */
const OPTION = new RegExp(`["']?\\btype["']?\\s*:\\s*["'](?:${TYPES.join("|")})["']\\s*(?:as const\\s*)?[,}]`, "u");
/** This function tells if the text of a module declares a strategy, a schema or an option. */
const declares = (text: string): boolean => NAMES.test(text) || OPTION.test(text);

describe("the options of the pages", () => {
  it("are the declarations of the strategy catalog, for each strategy of the pages", () => {
    expect(shown.length).toBeGreaterThan(50);
    expect(shown.flatMap((s) => differences(s, controlOptions(s)))).toEqual([]);
  });

  it("show a local change of a range as a difference", () => {
    const shared = shown.find((s) => keyOfStrategy(s) === "router/shared")!;
    const changed = controlOptions(shared).map((c) => (c.key === "k" ? { ...c, declaration: { ...c.declaration, max: 99 } as ControlEntry["declaration"] } : c));
    expect(differences(shared, changed)).toEqual(["router/shared.k has another declaration"]);
  });

  it("have no declaration in a module of the site", () => {
    const folder = new URL("./", import.meta.url);
    const files = readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts") && !/\.(?:test|test-util|d)\.ts$/u.test(f));
    expect(files).toContain("options.ts");
    expect(files.filter((f) => declares(readFileSync(new URL(f, folder), "utf8")))).toEqual([]);
  });

  it("find a plain object that declares an option, and not a type of the options", () => {
    expect(TYPES).toEqual(expect.arrayContaining(["number", "integer", "boolean", "enum"]));
    expect(declares('const K: ControlOption = { type: "integer", min: 1, max: 99, step: 1, default: 8, describe: "..." };')).toBe(true);
    expect(declares('const M = {\n  describe: "...",\n  "type": "enum",\n  values: ["a"],\n};')).toBe(true);
    expect(declares('type C = Extract<AnyOption, { readonly type: "number" | "integer" }>;')).toBe(false);
  });
});

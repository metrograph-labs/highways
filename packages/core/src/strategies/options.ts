// The declarations of the options have their home in `@mark1russell7/strategy-space`, and `layout-contract` exports them.
// This module gives them their old names here, with the steps of this package in the field `step` of an option.
import {
  type AnyOption,
  type DeclaredStrategy,
  optionIssue,
  type OptionDeclaration as SharedOptionDeclaration,
  type OptionIssue,
  type OptionSchema as SharedOptionSchema,
} from "@mark1russell7/layout-contract";
import type { Step } from "./model.ts";

export {
  type AnyOption,
  type BooleanOption,
  checkSchema,
  clampOptions,
  type EnumOption,
  listOptions,
  type NumberOption,
  optionDefaults,
  type OptionIssue,
  type OptionScale,
  type OptionSetting,
  sweepGrid,
  sweepOf,
  type SweepOptions,
  sweepValues,
  type ValueOption,
} from "@mark1russell7/layout-contract";

/**
 * The declaration that fits the type of an option value: numbers, booleans, string unions or other values.
 * A union of strings and other values takes an enum of the strings or a value declaration. An example is a rule or the name of a rule.
 */
export type OptionDeclaration<V> = SharedOptionDeclaration<V, Step>;

/** The declarations of the options of a strategy. The schema has one declaration for each key of the options type, and no other key. */
export type OptionSchema<O> = SharedOptionSchema<O, Step>;

/** The parts that the functions of the options read: a name, the defaults and the schema. Each strategy is a holder, and so is each record of `OPTION_RECORDS`. */
export interface OptionHolder<O extends object> {
  /** The name of the holder. The messages of `checkOptions` give it. */
  readonly name: string;
  /** The values of the options when the caller gives no value. */
  readonly defaults: Readonly<Partial<O>>;
  /** The declarations of the options. */
  readonly schema?: OptionSchema<O>;
}

/**
 * This function examines option values against the schema of a strategy or of a record of `OPTION_RECORDS`. It gives one issue for each key without a declaration.
 * It also gives one issue for each value of the wrong type, out of the range, not whole or not one of the values.
 * An option of the type `strategy` takes the strategy itself here. The shared rule also takes a key as a text, so this function refuses a text.
 *
 * It changes no value.
 * A strategy without a schema gives no issue.
 */
export function checkOptions<O extends object>(strategy: DeclaredStrategy<O, Step> | OptionHolder<O>, options: Partial<O>): OptionIssue[] {
  if (strategy.schema === undefined) return [];
  const schema = strategy.schema as Readonly<Record<string, AnyOption>>;
  return Object.entries(options).flatMap(([key, value]): OptionIssue[] => {
    const d = schema[key];
    if (d === undefined) return [{ key, value, problem: "unknown", message: `The ${"step" in strategy ? "strategy" : "record"} "${strategy.name}" has no option "${key}".` }];
    if (d.type === "strategy" && typeof value === "string") return [{ key, value, problem: "type", message: `The option "${key}" takes an object.` }];
    const issue = optionIssue(key, value, d);
    return issue === undefined ? [] : [issue];
  });
}

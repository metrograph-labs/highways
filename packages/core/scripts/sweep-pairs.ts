// The settings of a sweep that change two options together (TUNE). `sweep.ts --pairs <n>` reads this file.
// A sweep of one option at a time cannot see a gain that needs two options. A full grid of all the options has too many settings.
// So each pair of options gets `n` values of each option, and the other options keep their defaults.

/** The values of one option in a sweep. */
export interface PairOption {
  readonly key: string;
  readonly base: number;
  readonly values: readonly number[];
}

/** This function gives at most `count` values of a list. It keeps the first one and the last one, with even steps between them. */
export function spreadValues(values: readonly number[], count: number): number[] {
  if (values.length <= count) return [...values];
  if (count === 1) return [values[Math.floor(values.length / 2)]!];
  return Array.from({ length: count }, (_, i) => values[Math.round((i * (values.length - 1)) / (count - 1))]!);
}

/** This function gives each setting with two changed options. Each option has at most `count` values, and no value is a default. */
export function pairSettings(options: readonly PairOption[], count: number): Record<string, number>[] {
  if (!Number.isInteger(count) || count < 1) throw new Error("The count of the values of a pair is not a whole number of 1 or more.");
  const changed = options.map((o) => ({ key: o.key, values: spreadValues(o.values.filter((v) => v !== o.base), count) }));
  return changed.flatMap((a, i) => changed.slice(i + 1).flatMap((b) => a.values.flatMap((x) => b.values.map((y) => ({ [a.key]: x, [b.key]: y })))));
}

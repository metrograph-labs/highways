/**
 * The two sizes of a census test. A census test holds one law on each board of a large set.
 * The main check of each pull request reads a part of the set, so its time is short. The job `census` reads the whole set.
 * `vitest run --mode census` starts the whole set. `vitest.config.ts` then takes only the test files that import this module.
 * The source of the package has no types of Node.js, so the read names the type itself.
 */
export const CENSUS: boolean = (globalThis as { readonly process?: { readonly env: Readonly<Record<string, string | undefined>> } }).process?.env["CORE_CENSUS"] === "1";

/** This function gives the whole input to the job `census`, and the part to the main check. */
export const census = <W, P>(whole: W, part: P): W | P => (CENSUS ? whole : part);

// The test files with a part and a whole set. The main check of a pull request reads the part, and the job `census` reads the whole set.
// A test file with two sizes imports `src/census.test-util.ts`, so no hand list names the files. Started alone, this script writes the list.
import { globSync, readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The patterns of the test files of the core. */
export const TESTS: readonly string[] = ["src/**/*.{test,spec}.{ts,tsx}", "scripts/**/*.test.ts"];

const CORE = fileURLToPath(new URL("../..", import.meta.url));

/** This function gives the test files that import `census.test-util.ts`, from the folder of the core. */
export const censusFiles = (core: string = CORE): string[] =>
  globSync([...TESTS], { cwd: core })
    .filter((file) => /from "[./\w-]+\/census\.test-util\.ts"/.test(readFileSync(resolve(core, file), "utf8")))
    .map((file) => file.replaceAll("\\", "/"))
    .sort();

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = censusFiles();
  process.stdout.write(`${files.length} test files read their whole set:\n${files.join("\n")}\n`);
}

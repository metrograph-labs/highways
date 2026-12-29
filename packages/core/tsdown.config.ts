import { readFileSync } from "node:fs";
import { writeStrategyCatalog } from "@mark1russell7/layout-contract";
import { defineConfig, type UserConfig } from "tsdown";
import { strategyCatalog } from "./src/strategies/catalog.ts";

/** The file of the strategy catalog. The build writes it with the version of `package.json`, so the file and the package cannot differ. */
const catalogFile = {
  name: "strategy-catalog",
  generateBundle(this: { emitFile(file: { readonly type: "asset"; readonly fileName: string; readonly source: string }): unknown }): void {
    const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { readonly version: string };
    this.emitFile({ type: "asset", fileName: "strategy-catalog.json", source: writeStrategyCatalog(strategyCatalog, version) });
  },
};

/** The settings of the two builds. */
const shared = { entry: ["src/index.ts", "src/simple.ts"], outDir: "build", format: "esm", platform: "neutral" } satisfies UserConfig;

// The build of the package for npm: ES modules and their declarations in build/. The workspace uses the source.
// The first build has one file for each source file. With `sideEffects: false`, a bundler drops each file that a user does not import.
// The second build puts the declarations in one file. The two builds run at the same time, so each one cleans only its own files.
export default defineConfig([
  { ...shared, unbundle: true, clean: ["build/**/*.js", "build/**/*.js.map", "build/strategy-catalog.json"], dts: false, sourcemap: true, plugins: [catalogFile] },
  { ...shared, clean: ["build/**/*.d.ts", "build/**/*.d.ts.map"], dts: { dtsOnly: true }, publint: true, attw: { profile: "esm-only" } },
]);

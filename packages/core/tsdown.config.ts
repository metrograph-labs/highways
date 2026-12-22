import { readFileSync } from "node:fs";
import { writeStrategyCatalog } from "@mark1russell7/layout-contract";
import { defineConfig } from "tsdown";
import { strategyCatalog } from "./src/strategies/catalog.ts";

/** The file of the strategy catalog. The build writes it with the version of `package.json`, so the file and the package cannot differ. */
const catalogFile = {
  name: "strategy-catalog",
  generateBundle(this: { emitFile(file: { readonly type: "asset"; readonly fileName: string; readonly source: string }): unknown }): void {
    const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { readonly version: string };
    this.emitFile({ type: "asset", fileName: "strategy-catalog.json", source: writeStrategyCatalog(strategyCatalog, version) });
  },
};

// The build of the package for npm: one ES module and its declarations in build/. The workspace uses the source.
export default defineConfig({
  entry: ["src/index.ts"],
  outDir: "build",
  format: "esm",
  platform: "neutral",
  sourcemap: true,
  plugins: [catalogFile],
  publint: true,
  attw: { profile: "esm-only" },
});

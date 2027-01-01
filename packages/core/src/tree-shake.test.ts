// A user of one function must not get the whole package. The registries, the corpus families and the measures are most of its bytes.
// This test makes the real build, with the real value of `sideEffects`, then bundles a small user of it with the dependencies.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { writeStrategyCatalog } from "@mark1russell7/layout-contract";
import { build } from "tsdown";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import configs from "../tsdown.config.ts";
import { cornersRouter, strategyCatalog, type Graph } from "./index.ts";

/** A text that only the registry of the strategies has. */
const REGISTRY_TEXT = "A group with fewer edges stays unbundled.";

const packageDir = fileURLToPath(new URL("..", import.meta.url));
let outDir = "";

/** This function bundles a user that exports `names` of the root entry, and gives the path of the output. */
const bundleOf = (...names: string[]): Promise<string> => bundleFrom("index", names);

/** This function bundles a user that exports `names` of the entry `entry`, and gives the path of the output. */
async function bundleFrom(entry: string, names: readonly string[]): Promise<string> {
  const id = names.join("-");
  const user = join(outDir, `use-${id}.js`);
  writeFileSync(user, `export { ${names.join(", ")} } from "./${entry}.js";\n`);
  await build({ config: false, cwd: outDir, entry: [user], outDir: join(outDir, id), clean: false, format: "esm", platform: "neutral", minify: true, dts: false, deps: { alwaysBundle: [/./] }, logLevel: "silent" });
  return join(outDir, id, `use-${id}.js`);
}

describe("the bundle of a user of this package", () => {
  beforeAll(async () => {
    // The folder is in the package, so the bundler finds the dependencies.
    outDir = mkdtempSync(join(packageDir, "node_modules", ".tree-shake-"));
    const { sideEffects } = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8")) as { sideEffects?: boolean };
    // The build of the modules is the one with no declarations.
    const modules = configs.find((c) => c.dts === false);
    await build({ ...modules, config: false, cwd: packageDir, outDir, clean: false, logLevel: "silent" });
    writeFileSync(join(outDir, "package.json"), JSON.stringify({ type: "module", sideEffects }));
  }, 120_000);

  afterAll(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  it("has the file of the strategy catalog, with the bytes of the writer and the version of the package", () => {
    const { version } = JSON.parse(readFileSync(join(packageDir, "package.json"), "utf8")) as { version: string };
    expect(readFileSync(join(outDir, "strategy-catalog.json"), "utf8")).toBe(writeStrategyCatalog(strategyCatalog, version));
  });

  // The limits are above the bytes of this build and far below the bytes of a build with one file. The README has the two.
  it.each([
    ["polylineLength", 1_000],
    ["placeBadges", 10_000],
    ["sharedRouter", 100_000],
  ])("%s stays below %i bytes and has no registry", async (name, limit) => {
    const text = readFileSync(await bundleOf(name), "utf8");
    expect(Buffer.byteLength(text)).toBeLessThan(limit);
    expect(text).not.toContain(REGISTRY_TEXT);
  }, 60_000);

  it("the three routers of the entry `/simple` stay below 7000 bytes, with no marks and no registry", async () => {
    const text = readFileSync(await bundleFrom("simple", ["straightRoutes", "elbowRoutes", "aroundRoutes"]), "utf8");
    expect(Buffer.byteLength(text)).toBeLessThan(7_000);
    expect(text).not.toContain("through");
    expect(text).not.toContain(REGISTRY_TEXT);
  }, 60_000);

  it("holds the registry when the user imports it", async () => {
    expect(readFileSync(await bundleOf("STRATEGIES"), "utf8")).toContain(REGISTRY_TEXT);
  }, 60_000);

  it("routes a graph as the source does, so the bundler drops no code that a router uses", async () => {
    const graph: Graph = {
      nodes: [
        { id: "a", box: { x: 0, y: 0, w: 80, h: 40 } },
        { id: "b", box: { x: 240, y: 120, w: 80, h: 40 } },
        { id: "c", box: { x: 120, y: 60, w: 80, h: 40 } },
      ],
      edges: [
        { id: "ab", source: { node: "a" }, target: { node: "b" } },
        { id: "ac", source: { node: "a" }, target: { node: "c" } },
      ],
    };
    const bundle = (await import(/* @vite-ignore */ pathToFileURL(await bundleOf("cornersRouter")).href)) as { cornersRouter: typeof cornersRouter };
    expect(bundle.cornersRouter({ name: "corners" }).route(graph)).toEqual(cornersRouter({ name: "corners" }).route(graph));
  }, 60_000);

  it("has one output file for each source file of the entry", () => {
    expect(readdirSync(outDir, { recursive: true }).filter((f) => String(f).endsWith(".js")).length).toBeGreaterThan(100);
  });
});

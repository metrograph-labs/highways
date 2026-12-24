import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as core from "./index.ts";

/** The modules that the entry of the package exports with a star. */
const STARS = [...readFileSync(new URL("./index.ts", import.meta.url), "utf8").matchAll(/^export \* from "(.+)";$/gm)].map((m) => m[1] as string);

/** An export by name hides an export with a star of the same name, and the compiler gives no error. */
describe("the exports of the package", () => {
  it("no export by name hides an export with a star", async () => {
    expect(STARS.length).toBeGreaterThan(10);
    const all = core as Readonly<Record<string, unknown>>;
    const hidden: string[] = [];
    for (const path of STARS) {
      const part = (await import(new URL(path, import.meta.url).href)) as Readonly<Record<string, unknown>>;
      for (const [name, value] of Object.entries(part)) if (all[name] !== value) hidden.push(`${path} ${name}`);
    }
    expect(hidden).toEqual([]);
  });
});

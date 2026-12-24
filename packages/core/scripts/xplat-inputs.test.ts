// The test of the committed inputs of the workflow `Xplat`: 24 graphs and the 75 rows that the verdict states.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const folder = fileURLToPath(new URL("data/xplat/", import.meta.url));
const graphs = (dir: string): string[] => readdirSync(folder + dir).filter((f) => f.endsWith(".json.gz")).map((f) => dir + f);
const text = (file: string): Buffer => gunzipSync(readFileSync(folder + file));

/** The count of the rows of some inputs: the routers of `routes[]`, `corners` and the extra router of the workflow. */
const rows = (files: readonly string[]): number =>
  files.reduce((n, f) => n + new Set([...(JSON.parse(text(f).toString("utf8")) as { routes: { router: string }[] }).routes.map((r) => r.router), "corners", "shared-stretch"]).size, 0);

describe("the inputs of Xplat", () => {
  it("holds 3 graphs for a short run, and 24 graphs with the folder all", () => {
    expect(graphs("")).toHaveLength(3);
    const names = [...graphs(""), ...graphs("all/")].map((f) => f.replace("all/", "").slice(0, 2)).sort();
    expect(names).toEqual(Array.from({ length: 24 }, (_, i) => String(i + 1).padStart(2, "0")));
  });

  it("gives the rows that the verdict of the workflow states", () => {
    expect(rows(graphs(""))).toBe(10);
    expect(rows([...graphs(""), ...graphs("all/")])).toBe(75);
  });

  it("has the bytes of the artifact of the joint bench", () => {
    const hash = createHash("sha256");
    for (const f of [...graphs(""), ...graphs("all/")].sort((a, b) => (a.replace("all/", "") < b.replace("all/", "") ? -1 : 1))) hash.update(text(f));
    expect(hash.digest("hex")).toBe("3c4e8665a7c82983a0a036bde64ae3f9fd98b193600733f6d257210d7a4b73c5");
  });
});

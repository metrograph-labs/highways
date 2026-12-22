import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { importClosure, importsOf, opaqueImports } from "./scope.ts";

describe("the imports of a source text", () => {
  it("reads each form of an import, and leaves out each type import", () => {
    const source = [
      'import a from "./a.ts";',
      'import {\n  b,\n  c,\n} from "./b.ts";',
      'import "./c.ts";',
      'export { d } from "./d.ts";',
      'export * from "./e.ts";',
      'import type { F } from "./f.ts";',
      'export type { G } from "./g.ts";',
      'export const h = "./h.ts";',
      'const i = await import("./i.ts");',
    ].join("\n");
    expect(importsOf(source).sort()).toEqual(["./a.ts", "./b.ts", "./c.ts", "./d.ts", "./e.ts", "./i.ts"]);
  });
});

describe("the forms of import that the walk cannot read", () => {
  it("counts each unknown form, and no known form", () => {
    expect(opaqueImports('import a from "./a.ts";\nimport type { B } from "./b.ts";\nconst c = await import("./c.ts");\nconst d = import.meta.url;\n')).toBe(0);
    expect(opaqueImports("// The gate calls `import()` in its job.\n/** Use `require(x)`. */\n")).toBe(0);
    expect(opaqueImports("import a from './a.ts';\n")).toBe(1);
    expect(opaqueImports("const a = await import(name);\n")).toBe(1);
    expect(opaqueImports('const a = require("./a.ts");\n')).toBe(1);
    expect(opaqueImports('const a = new Worker("./a.ts");\n')).toBe(1);
  });
});

describe("the walk of the imports", () => {
  it("throws an error for a target that does not exist, and for an unknown form", () => {
    const root = mkdtempSync(join(tmpdir(), "scope-"));
    writeFileSync(join(root, "a.ts"), 'import "./gone.ts";\n');
    writeFileSync(join(root, "b.ts"), "const c = await import(name);\n");
    expect(() => importClosure(root, ["a.ts"])).toThrow(/no file/);
    expect(() => importClosure(root, ["b.ts"])).toThrow(/cannot read/);
    expect(importClosure(root, ["b.ts"], { "b.ts": 1 }).files).toEqual(["b.ts"]);
  });

  it("reaches each file of a chain and each package, and ends on a cycle", () => {
    const root = mkdtempSync(join(tmpdir(), "scope-"));
    mkdirSync(join(root, "sub"));
    writeFileSync(join(root, "a.ts"), 'import "./sub/b.ts";\nimport "node:fs";\n');
    writeFileSync(join(root, "sub", "b.ts"), 'import "../a.ts";\nimport "some-package";\n');
    writeFileSync(join(root, "other.ts"), "");
    expect(importClosure(root, ["a.ts"])).toEqual({ files: ["a.ts", "sub/b.ts"], packages: ["some-package"] });
  });
});

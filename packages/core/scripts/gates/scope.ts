// The walk of the imports of a program (GATE-SCOPE). `gate-plan.ts` uses it, so that no hand list says what a gate reads.
// A type import has no effect on the time of a route, so the walk leaves it out.
// The walk fails closed. A missing file or an unknown form of import is an error, and the plan then starts the gate.
import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

/** The result of a walk: the files that the start files reach and the packages that they import. */
export interface Closure {
  /** The paths of the files, from the root of the walk, with forward slashes, in sorted order. */
  readonly files: readonly string[];
  /** The names of the packages, in sorted order. */
  readonly packages: readonly string[];
}

/** This function gives the targets of the imports of a source text. It leaves out `import type` and `export type`. */
export function importsOf(source: string): string[] {
  const fixed = source.matchAll(/^\s*(?:import|export)\s+(?!type\s)(?:[^"';]*?\sfrom\s+)?"([^"]+)"/gm);
  const dynamic = source.matchAll(/\bimport\("([^"]+)"\)/g);
  return [...fixed, ...dynamic].map((m) => m[1]!);
}

/** This function counts the forms of import in a source text that `importsOf` does not read. It leaves out comments. */
export function opaqueImports(source: string): number {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const read = code.replace(/^\s*(?:import|export)\s+(?:type\s+)?(?:[^"';]*?\sfrom\s+)?"[^"]+"/gm, "").replace(/\bimport\("[^"]+"\)/g, "");
  return [...read.matchAll(/^\s*import\b(?!\.meta)|\bimport\(|\brequire\(|\bnew Worker\(/gm)].length;
}

/**
 * This function walks the imports from the start files, and gives each file and each package that they reach.
 * It throws an error for a file that does not exist, and for an unknown form of import.
 */
export function importClosure(root: string, starts: readonly string[], known: Readonly<Record<string, number>> = {}): Closure {
  const seen = new Set<string>();
  const packages = new Set<string>();
  const stack = starts.map((start) => resolve(root, start));
  while (stack.length > 0) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    if (!existsSync(file)) throw new Error(`The walk found no file ${file}.`);
    seen.add(file);
    const source = readFileSync(file, "utf8");
    const opaque = opaqueImports(source);
    if (opaque !== (known[relative(root, file).replaceAll("\\", "/")] ?? 0)) throw new Error(`The file ${file} has ${opaque} imports that the walk cannot read.`);
    for (const target of importsOf(source)) {
      if (target.startsWith(".")) stack.push(resolve(dirname(file), target));
      else if (!target.startsWith("node:")) packages.add(target);
    }
  }
  return { files: [...seen].map((file) => relative(root, file).replaceAll("\\", "/")).sort(), packages: [...packages].sort() };
}

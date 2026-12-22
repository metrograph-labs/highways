// The gate of the prose lint. The first test holds the scope: the scripts are in it. The second test holds the glossary:
// each word of `ste.config.json` is in the prose that the lint reads. A person decides if a word is a real term.
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { extractCode, loadConfig } from "@mark1russell7/ste-lint";

const ROOT = resolve(import.meta.dirname, "../..");
const config = loadConfig({ cwd: ROOT, configPath: join(ROOT, "ste.config.json") });
const files = globSync([...config.include], { cwd: ROOT, exclude: [...config.ignore] }).sort();

/** This function gives the prose of a file: the text of a Markdown file or of the doc comments, without the code. */
function proseOf(file: string): string {
  const text = readFileSync(join(ROOT, file), "utf8");
  const prose = file.endsWith(".md") ? text.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1/gm, "") : extractCode(text, file).blocks.flatMap((b) => b.block.lines.map((l) => l.text)).join("\n");
  return prose.replace(/`[^`\n]*`/g, "");
}

/** This function gives each word that no text holds as a full word. It stops at the text that has the last of them. */
function unusedWords(words: readonly string[], texts: Iterable<string>): string[] {
  let left = words.map((word) => ({ word, at: new RegExp(`(?<![\\w-])${RegExp.escape(word)}(?![\\w-])`) }));
  for (const text of texts) {
    if (left.length === 0) break;
    left = left.filter(({ at }) => !at.test(text));
  }
  return left.map(({ word }) => word);
}

function* proses(): Generator<string> {
  for (const file of files) yield proseOf(file);
}

test("the prose lint reads the source and the scripts of each package, and the scripts of the repository", () => {
  for (const [what, at] of [["source", /^packages\/core\/src\//], ["scripts of a package", /^packages\/core\/scripts\//], ["scripts of the repository", /^scripts\//]] as const) {
    assert.ok(files.some((f) => at.test(f)), `ste.config.json does not read the ${what}`);
  }
});

test("each word of the glossary is in the prose", () => {
  const words = [...config.technicalNouns, ...config.technicalVerbs, ...config.properNouns];
  assert.ok(words.length > 0);
  assert.deepEqual(unusedWords(words, proses()), [], "remove these words from the glossary of ste.config.json");
});

test("a word that is only a part of another word is not in use", () => {
  assert.deepEqual(unusedWords(["ASD", "ASD-STE100", "Zorble"], ["The rules of ASD-STE100."]), ["ASD", "Zorble"]);
});

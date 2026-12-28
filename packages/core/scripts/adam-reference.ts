// The independent reference of the rule file `adam` (RULE-036): `node scripts/adam-reference.ts`. It needs the full git history.
// The router `adam` reads `ADAM_RULES`, so a comparison of the two tells nothing about the file. The last hand-written `adam` is in the parent of commit 35566b35.
// The script takes that source from git and runs it on the 150 boards of `screen-v3`, with the other modules of the checkout.
// It writes the count of the boards with other bytes, and the digest that `src/routers/rules/index.test.ts` holds.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { resultHash } from "../src/bench/screen/exercise.ts";
import { inputGraph } from "../src/bench/screen/forms.ts";
import { sha256Hex } from "../src/bench/screen/hash.ts";
import { SCREEN_SETS, screenInputs } from "../src/bench/screen/index.ts";
import type { Strategy } from "../src/strategies/model.ts";
import { ADAM_DEFAULTS, type AdamOptions } from "../src/routers/adam/index.ts";
import { RULES_DEFAULTS, rulesStrategy } from "../src/routers/rules/index.ts";

const SOURCE = "35566b35^:packages/core/src/routers/adam/index.ts";
const routers = new URL("../src/routers/", import.meta.url);

const folder = mkdtempSync(join(tmpdir(), "adam-reference-"));
try {
  const text = execFileSync("git", ["show", SOURCE], { encoding: "utf8", cwd: new URL("../../../", import.meta.url) })
    .replaceAll('"@mark1russell7/layout-contract"', JSON.stringify(import.meta.resolve("@mark1russell7/layout-contract")))
    .replaceAll('"../../', `"${new URL("../", routers).href}`)
    .replaceAll('"../', `"${routers.href}`);
  const file = join(folder, "adam.ts");
  writeFileSync(file, text);
  const { adamStrategy } = (await import(pathToFileURL(file).href)) as { adamStrategy: Strategy<"router", AdamOptions> };
  const hashes: string[] = [];
  let other = 0;
  for (const input of screenInputs(SCREEN_SETS["screen-v3"]!)) {
    const graph = inputGraph(input);
    const byHand = adamStrategy.run(graph, { ...ADAM_DEFAULTS });
    if (JSON.stringify(byHand) !== JSON.stringify(rulesStrategy.run(graph, { ...RULES_DEFAULTS, preset: "adam" }))) other++;
    hashes.push(resultHash(byHand));
  }
  console.log(`The rule file gives other bytes than the hand-written adam on ${other} of ${hashes.length} boards. The digest of the hand-written adam is ${sha256Hex(hashes.join("\n")).slice(0, 16)}.`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}

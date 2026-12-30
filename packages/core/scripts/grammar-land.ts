// The landing of the grammar screen (D23 step 4). Start it from `packages/core`: `node scripts/grammar-land.ts <grammar-screen.json> --run <id> [--out <file>]`.
// The input is the file of the artifact `grammar-screen` of a run of the workflow `Grammar screen`.
// The script refuses a screen of another space, a partial screen and a screen with no record of a point (FAIL-CLOSED).
// It writes `scripts/data/grammar-screen/record.json` with the id of the run and with no output hashes, because the artifact keeps them.
// `kpi.json` of the site reads the counts of that record.
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { routeDrawSpace } from "../src/route-space.ts";
import { GRAMMAR_SCREEN_SCHEMA, missingText, type GrammarScreen, type JoinedPoint } from "./grammar-join.ts";
import { spaceDigest } from "./space-size-rows.ts";

/** One point of the landed record. The output hashes stay in the artifact of the run. */
export type LandedPoint = Omit<JoinedPoint, "outputs" | "stage">;

/** The landed record: the joined screen with the id of its run. */
export interface LandedGrammarScreen extends Omit<GrammarScreen, "points"> {
  readonly run: string;
  readonly points: readonly LandedPoint[];
}

/**
 * This function gives the landed record of a joined screen.
 *
 * A point that the time limit stopped is a result, and its row has the count of the stopped inputs. A missing point is not a result.
 *
 * @throws Error when the screen has another form or another space, or when a point or a record is missing.
 */
export function landGrammarScreen(screen: GrammarScreen, run: string): LandedGrammarScreen {
  if (screen.schema !== GRAMMAR_SCREEN_SCHEMA) throw new Error(`The file has the form ${screen.schema}, and the landing reads ${GRAMMAR_SCREEN_SCHEMA}.`);
  if (!/^\d+$/.test(run)) throw new Error(`The id of a run is a number, and not "${run}".`);
  if (screen.digest !== spaceDigest(routeDrawSpace)) throw new Error("The screen has the digest of another space, so its points are stale.");
  // A join of an older commit has the same form and no list of the missing points.
  if (!Array.isArray(screen.missing)) throw new Error("The file has no list of the missing points, so an older join wrote it. Join the files of the run again.");
  if (screen.missing.length > 0) throw new Error(`The screen has no result of ${missingText(screen.missing)}. Start the missing jobs of the run again, and land the new join.`);
  if (screen.points.length !== screen.n) throw new Error(`The screen has ${screen.points.length} points of ${screen.n}.`);
  if (screen.records !== screen.n * screen.inputs) throw new Error(`The screen has ${screen.records} records, and ${screen.n} points on ${screen.inputs} inputs need ${screen.n * screen.inputs}.`);
  const { points, ...head } = screen;
  return { ...head, run, points: points.map(({ index, id, seconds, skipped, stopped, hard, medians }) => ({ index, id, ...(seconds === undefined ? {} : { seconds }), skipped, stopped, hard, medians })) };
}

/** This function gives the text of the landed record, with one line for each point. */
export function landedText({ points, ...head }: LandedGrammarScreen): string {
  return `${JSON.stringify(head).slice(0, -1)},\n"points":[\n${points.map((p) => JSON.stringify(p)).join(",\n")}\n]}\n`;
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const opt = (name: string): string | undefined => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const [file, run] = [args[0], opt("--run")];
  if (file === undefined || file.startsWith("--") || run === undefined) throw new Error("Give the file of the artifact first, and the id of the run with --run.");
  const landed = landGrammarScreen(JSON.parse(readFileSync(file, "utf8")) as GrammarScreen, run);
  const out = opt("--out") ?? fileURLToPath(new URL("data/grammar-screen/record.json", import.meta.url));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, landedText(landed));
  console.log(`${out}: ${landed.n} points on ${landed.inputs} inputs, ${landed.distinct} with an output of their own, ${landed.stopped} stopped at the time limit, ${landed.secondsPerPoint} s for each point.`);
}

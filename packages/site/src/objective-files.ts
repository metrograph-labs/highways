/// <reference types="node" />
// The build reads the committed record of the tuning harness with this function. It reads the repository on disk, and it does not use the network.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_STRATEGIES, listStrategies, STEPS } from "@mark1russell7/highways";
import { parseTune } from "@mark1russell7/highways/tune";
import { TUNE_PATH, tuneView, type TuneView } from "./objective.ts";

/** The strategies of the registry of the strategies page, as `<step>/<name>`. */
const CARDS = STEPS.flatMap((step) => listStrategies(ALL_STRATEGIES, step).map((s) => `${step}/${s.name}`));

/** This function gives the settings of the repository at `root`, as a page reads them. */
export const readTune = (root: string): TuneView => tuneView(parseTune(readFileSync(join(root, TUNE_PATH), "utf8")), CARDS);

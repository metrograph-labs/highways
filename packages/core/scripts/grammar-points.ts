// The points of the first grammar screen (D23-POINTS): a seeded sample of `routeDrawSpace`, written as one file for the jobs of the screen.
// Write the file from the root of the repository: `node packages/core/scripts/grammar-points.ts <file> [n] [seed] [shards] [set] [seconds]`.
// The defaults are 1000 points, the seed 1 and 8 shards. Each job of the screen reads its shard with `readShard`.
// The shards have a similar expected time, from the measured times in `data/grammar-screen/times.json` (D23-PARTS).
// With `budget:<seconds>` in the place of the count of shards, the plan gives the smallest count of shards that keeps each one within the budget.
// The last value is the time limit of one point in seconds. No point costs more in the plan. The default is that of `grammar-screen.ts`.
// The times hold for one screen set. For another set, the shards share the points by index.
// The last line of the output is the list of the shards as JSON, for the matrix of the workflow.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { routeDrawSpace } from "../src/route-space.ts";
import { partsForBudget, planParts, pointCosts, type GrammarTimes } from "./grammar-plan-rows.ts";
import { POINT_LIMIT_S } from "./grammar-limit.ts";
import { pointsFile, withParts } from "./grammar-points-rows.ts";
import { GRAMMAR_TIMES_PATH } from "./grammar-times.ts";

const [out = "out/grammar-points/points.json", n = "1000", seed = "1", shards = "8", set = "screen-v1", seconds = String(POINT_LIMIT_S)] = process.argv.slice(2);
const budget = /^budget:(\d+)$/.exec(shards)?.[1];
const drawn = pointsFile(routeDrawSpace, { n: Number(n), seed: Number(seed), shards: budget === undefined ? Number(shards) : 1 });
const times = JSON.parse(readFileSync(GRAMMAR_TIMES_PATH, "utf8")) as GrammarTimes;
const costs = pointCosts(drawn.points, times, Number(seconds));
if (times.set !== set && budget !== undefined) throw new Error(`The times are of the set ${times.set}, so a budget has no plan for the set ${set}. Give the count of the shards.`);
const file = times.set !== set ? drawn : withParts(drawn, budget === undefined ? planParts(costs, times.inputs, Number(shards)) : partsForBudget(costs, times.inputs, Number(budget)));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(file)}\n`);
const taken = (file.parts ?? []).map((p) => p.seconds);
console.log(`${file.space}: ${file.points.length} points, seed ${file.seed}, ${file.shards} shards, in ${out}`);
if (taken.length > 0) console.log(`${costs.filter((c) => c.measured).length} points have a measured time. The shards take ${Math.min(...taken)} s to ${Math.max(...taken)} s on the slowest processor, with at most ${seconds} s for each point.`);
console.log(JSON.stringify(Array.from({ length: file.shards }, (_, k) => k)));

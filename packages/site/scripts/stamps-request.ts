// The step of `Screen` that opens the pull request of the stamps, after the push of the branch `stamps/verdicts` (STAMP-PR).
// Start from the root: `node packages/site/scripts/stamps-request.ts <run>`. The files of `docs/research/verdicts` have the stamps of `stamps-land.ts`.
// The script needs `GH_TOKEN`, a token that can write pull requests, and `GITHUB_REPOSITORY`. `GITHUB_API_URL` gives another address of the API.
// It opens a draft, or it writes the new read into the open pull request of the branch. It marks nothing ready and merges nothing.
import { appendFileSync } from "node:fs";
import { createPrinter } from "@mark1russell7/text/print";
import { callerOf } from "@procedures/client/browser";
import { fetchTransport } from "polite-crawler/api";
import { HostScheduler, realClock } from "polite-crawler/politeness";
import { snapshotFiles } from "../src/results-files.ts";
import { readOfRun, stampsModule } from "../src/stamps-request.ts";

const run = Number(process.argv[2]);
const { GH_TOKEN: token = "", GITHUB_REPOSITORY: repo = "", GITHUB_API_URL: api = "https://api.github.com", GITHUB_STEP_SUMMARY: summary } = process.env;
// The printer puts a mark in place of the token.
const printer = createPrinter({ out: process.stdout, err: process.stderr, secrets: token === "" ? [] : [token] });
if (!Number.isInteger(run) || run <= 0 || token === "" || repo === "") {
  printer.warn("Start: node packages/site/scripts/stamps-request.ts <run>, with GH_TOKEN and GITHUB_REPOSITORY.");
  process.exit(2);
}
const read = readOfRun(snapshotFiles("."), run);
if (read === undefined) throw new Error(`No snapshot has a stamp of run ${run}. Start snapshots-land.ts first.`);
const call = callerOf(stampsModule({ pace: { scheduler: new HostScheduler(realClock, 1), now: realClock.now }, transport: fetchTransport({ userAgent: "verdict-stamps/1.0" }), api, token }));
const answer = (await call(["stamps", "request"], { repo, read })) as { action: string; number: number; url: string };
const line = `The pull request ${answer.url} is ${answer.action} with ${read.names.length} stamps${(read.fresh ?? []).length === 0 ? "" : ` and ${read.fresh!.length} new snapshots`} of run ${run}.`;
printer.line(line);
if (summary !== undefined && summary !== "") appendFileSync(summary, `${line}\n`);

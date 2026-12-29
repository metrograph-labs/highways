// The step of `Screen` that tells the owner of the repository when a full read of the verdict snapshots failed.
// Start: `node packages/site/scripts/read-notice.ts <run> <results>`. `<results>` is the JSON text of `needs` of the job, for example `{"stamps":{"result":"failure"}}`.
// The script needs `GH_TOKEN`, a token that can write issues, and `GITHUB_REPOSITORY`. `NOTICE_ASSIGNEE` gives the login of the person who gets the issue.
// Each failed run gives one notice: a new issue, or a comment in the open one. With no failed job, the script sends nothing.
// A job past its time limit can have the result `cancelled`, so that result counts too. A run that a person cancels does not start this step.
import { createPrinter } from "@mark1russell7/text/print";
import { callerOf } from "@procedures/client/browser";
import { fetchTransport } from "polite-crawler/api";
import { HostScheduler, realClock } from "polite-crawler/politeness";
import * as z from "zod";
import { stampsModule } from "../src/stamps-request.ts";

const run = Number(process.argv[2]);
const { GH_TOKEN: token = "", GITHUB_REPOSITORY: repo = "", GITHUB_API_URL: api = "https://api.github.com", NOTICE_ASSIGNEE: assignee = "" } = process.env;
const printer = createPrinter({ out: process.stdout, err: process.stderr, secrets: token === "" ? [] : [token] });
if (!Number.isInteger(run) || run <= 0 || process.argv[3] === undefined || token === "" || repo === "") {
  printer.warn("Start: node packages/site/scripts/read-notice.ts <run> <results>, with GH_TOKEN and GITHUB_REPOSITORY.");
  process.exit(2);
}
const results = z.record(z.string(), z.object({ result: z.string() })).parse(JSON.parse(process.argv[3]));
const jobs = Object.entries(results).filter(([, r]) => r.result === "failure" || r.result === "cancelled").map(([name]) => name);
if (jobs.length === 0) printer.line(`No job of run ${run} failed, so there is no notice.`);
else {
  const call = callerOf(stampsModule({ pace: { scheduler: new HostScheduler(realClock, 1), now: realClock.now }, transport: fetchTransport({ userAgent: "verdict-stamps/1.0" }), api, token }));
  const answer = (await call(["stamps", "notice"], { repo, run, jobs, ...(assignee === "" ? {} : { assignee }) })) as { action: string; number: number; url: string };
  printer.line(`The failed read of run ${run} is ${answer.action} in ${answer.url}.`);
}

// The pull request with the stamps of a full read of `Screen` (STAMP-PR). The job `stamps-pr` pushes the branch and then makes this typed call.
// Only a script and the tests import this module, because it calls the API of GitHub.
import { diagnostics } from "@mark1russell7/otel-ts/log";
import { createProcedure, type ProcedureModule } from "@procedures/client/browser";
import { createProcedureTelemetry } from "@procedures/client/observed";
import { send, type Pace, type Reply, type Transport } from "polite-crawler/api";
import * as z from "zod";
import { parseSnapshot } from "./results-data.ts";
import type { SnapshotFile } from "./verdict-land.ts";

/** The scope of the spans, the metrics and the logs of the call. */
export const STAMPS_SCOPE = "highways-stamps";
/** The branch of the pull request. Only the job `stamps-pr` writes to it, and each read starts it again from `main`. */
export const STAMPS_BRANCH = "stamps/verdicts";

const log = diagnostics(STAMPS_SCOPE);
const { observed } = createProcedureTelemetry({
  scope: STAMPS_SCOPE,
  durationMetric: "stamps.call.duration",
  durationDescription: "The duration of each typed call of the stamps, in seconds.",
  failureEvent: "stamps.call.failed",
  failureBody: (method, errorType) => `The call ${method} failed with ${errorType}.`,
});

/** The read that a pull request brings: the run of `Screen`, its core, the stamped snapshots and the new ones. */
export const readSchema = z.object({ run: z.number().int().positive(), core: z.string().min(1), date: z.string().min(1), names: z.array(z.string().min(1)), fresh: z.array(z.string().min(1)).default([]), total: z.number().int().positive() })
  .refine((r) => r.names.length + r.fresh.length > 0, "A read needs one snapshot or more.");
/** The type of a read. */
export type StampRead = z.input<typeof readSchema>;

/** This function gives the read of `run` in the snapshots, or `undefined` when no snapshot has a stamp or the rows of that run. */
export function readOfRun(files: readonly SnapshotFile[], run: number): StampRead | undefined {
  const parsed = files.map((f) => ({ name: f.name, snapshot: parseSnapshot(f.text, f.name) }));
  const stamped = parsed.filter((p) => p.snapshot.verified?.run === run);
  const fresh = parsed.filter((p) => p.snapshot.run === run);
  const first = stamped[0]?.snapshot.verified ?? fresh[0]?.snapshot;
  if (first === undefined) return undefined;
  return { run, core: first.core, date: first.date, names: stamped.map((s) => s.name), ...(fresh.length === 0 ? {} : { fresh: fresh.map((s) => s.name) }), total: files.length };
}

/** This function gives the title and the text of the pull request. */
export function requestText(repo: string, read: StampRead): { readonly title: string; readonly body: string } {
  const list = (names: readonly string[]): string => names.map((n) => `- \`${n}\``).join("\n");
  const fresh = read.fresh ?? [];
  return {
    title: `docs(research): the verdict ${fresh.length === 0 ? "stamps" : "snapshots"} of the read on core ${read.core}`,
    body: [
      `The run [${read.run}](https://github.com/${repo}/actions/runs/${read.run}) of \`Screen\` read the verdict snapshots on core ${read.core} (${read.date}).`,
      `${read.names.length} of ${read.total} snapshots get its stamp. Each one has the same rows as before, and only the line \`verified\` changes.`,
      ...(read.names.length === 0 ? [] : [list(read.names)]),
      ...(fresh.length === 0
        ? []
        : [
            `${fresh.length} of ${read.total} snapshots are new, because one row or more moved. Each one has its record file. The record of the route pairs and the queue of the ideas read them.`,
            list(fresh),
            "The summary of the job `stamps-pr` has each row that moved. Before the merge, find the commit that moved the rows and write it into `docs/research/CATALOG.md`. A moved label can also change `docs/research/key-split` and the counts of the prose.",
          ]),
      "The job `stamps-pr` made this pull request. The next full read writes the branch again, so do not add a commit to it.",
    ].join("\n\n"),
  };
}

/** The parts that the calls need from outside. The tests give a transport with no network. */
export interface StampsAccess {
  readonly pace: Pace;
  readonly transport: Transport;
  /** The address of the API, for example `https://api.github.com`. */
  readonly api: string;
  /** The token of GitHub. It goes only into the header of a request. */
  readonly token: string;
}

const pullSchema = z.object({ number: z.number().int(), html_url: z.string(), draft: z.boolean().optional() });

/** This function gives the reason that GitHub gave for a refusal. A body with no such field gives an empty text. */
function reasonOf(reply: Reply): string {
  try {
    const { message } = z.object({ message: z.string() }).parse(JSON.parse(reply.body));
    return ` GitHub tells: ${message}`;
  } catch {
    return "";
  }
}

/** The title of the issue that tells a failed read. It is the key of the open issue, so the repository has at most one. */
export const NOTICE_TITLE = "The scheduled read of the verdict snapshots failed";

/** This function gives the text of a notice of the failed run. */
export function noticeText(repo: string, run: number, jobs: readonly string[]): string {
  return [
    `The run [${run}](https://github.com/${repo}/actions/runs/${run}) of \`Screen\` read the verdict snapshots, and it failed.`,
    `The jobs with no success: ${jobs.map((j) => `\`${j}\``).join(", ")}.`,
    "The test of `results-lag` stops the second minor release after the last read. So a failed read can stop a release.",
    "`docs/research/verdicts/README.md` tells how to land a run by hand. Close this issue after the next good read.",
  ].join("\n\n");
}

const issueSchema = z.object({ number: z.number().int(), html_url: z.string(), title: z.string(), body: z.string().nullable(), pull_request: z.unknown().optional() });
const commentSchema = z.object({ body: z.string().nullable().optional() });

/** The largest number of entries of one page of a list of GitHub. */
const PAGE = 100;

/**
 * This function gives the operations on the pull request of the stamps as typed calls.
 *
 * - `stamps.request`: it opens a draft pull request for the branch, or it writes the new read into the open one. Thus the repository has at most one.
 * - `stamps.notice`: it tells a failed read one time. It opens an issue, or it adds a comment to the open one. A second try of the same run adds nothing.
 */
export function stampsModule(access: StampsAccess): ProcedureModule {
  const api = access.api.replace(/\/+$/u, "");
  const github = async (what: string, method: string, path: string, body?: unknown): Promise<unknown> => {
    const { reply } = await send(access.pace, access.transport, {
      source: "GitHub",
      host: new URL(api).host,
      what,
      secrets: [access.token],
      exchange: {
        method,
        url: `${api}${path}`,
        headers: { authorization: `Bearer ${access.token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", ...(body === undefined ? {} : { "content-type": "application/json" }) },
        body: body === undefined ? null : JSON.stringify(body),
      },
    });
    if (reply.status < 200 || reply.status > 299) {
      log.error(`${what}: the status ${reply.status}.`, { "http.response.status_code": reply.status });
      throw new Error(`${what}: the status ${reply.status}.${reasonOf(reply)}`);
    }
    return JSON.parse(reply.body);
  };

  /** This function gives each entry of a list of GitHub, from all its pages. */
  const listed = async <T>(what: string, path: string, entry: z.ZodType<T>): Promise<T[]> => {
    const entries: T[] = [];
    for (let page = 1; ; page++) {
      const part = z.array(entry).parse(await github(what, "GET", `${path}${path.includes("?") ? "&" : "?"}per_page=${PAGE}&page=${page}`));
      entries.push(...part);
      if (part.length < PAGE) return entries;
    }
  };

  const request = createProcedure()
    .path(["stamps", "request"])
    .input(z.object({ repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/u), branch: z.string().min(1).default(STAMPS_BRANCH), base: z.string().min(1).default("main"), read: readSchema }))
    .output(z.object({ action: z.enum(["opened", "updated"]), number: z.number(), url: z.string() }))
    .handler(({ repo, branch, base, read }) => observed("stamps.request", async () => {
      const { title, body } = requestText(repo, read);
      const query = new URLSearchParams({ state: "open", base, head: `${repo.split("/")[0]}:${branch}` });
      const [open] = z.array(pullSchema).parse(await github("The list of the open pull requests", "GET", `/repos/${repo}/pulls?${query}`));
      const pull = pullSchema.parse(
        open === undefined
          ? await github("The new pull request", "POST", `/repos/${repo}/pulls`, { title, body, head: branch, base, draft: true })
          : await github(`The pull request ${open.number}`, "PATCH", `/repos/${repo}/pulls/${open.number}`, { title, body }),
      );
      const action = open === undefined ? "opened" : "updated";
      log.info(`The pull request ${pull.number} is ${action} with the read of run ${read.run}.`, { "stamps.run": read.run, "stamps.action": action });
      return { action, number: pull.number, url: pull.html_url } as const;
    }))
    .build();

  const notice = createProcedure()
    .path(["stamps", "notice"])
    .input(z.object({ repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/u), run: z.number().int().positive(), jobs: z.array(z.string().min(1)).min(1), assignee: z.string().min(1).optional() }))
    .output(z.object({ action: z.enum(["opened", "added", "known"]), number: z.number(), url: z.string() }))
    .handler(({ repo, run, jobs, assignee }) => observed("stamps.notice", async () => {
      const issues = `/repos/${repo}/issues`;
      const body = noticeText(repo, run, jobs);
      const link = `/actions/runs/${run})`;
      // The list also has the pull requests.
      const open = (await listed("The list of the open issues", `${issues}?state=open`, issueSchema)).find((i) => i.title === NOTICE_TITLE && i.pull_request === undefined);
      let action: "opened" | "added" | "known" = "opened";
      let issue = open;
      if (issue === undefined) issue = issueSchema.parse(await github("The new issue", "POST", issues, { title: NOTICE_TITLE, body, ...(assignee === undefined ? {} : { assignees: [assignee] }) }));
      else {
        const comments = await listed(`The comments of the issue ${issue.number}`, `${issues}/${issue.number}/comments`, commentSchema);
        action = [issue, ...comments].some((c) => c.body?.includes(link)) ? "known" : "added";
        if (action === "added") await github(`The new comment of the issue ${issue.number}`, "POST", `${issues}/${issue.number}/comments`, { body });
      }
      log.warn(`The failed read of run ${run} is ${action} in the issue ${issue.number}.`, { "stamps.run": run, "stamps.action": action });
      return { action, number: issue.number, url: issue.html_url };
    }))
    .build();
  return { name: "stamps", procedures: [request, notice] };
}

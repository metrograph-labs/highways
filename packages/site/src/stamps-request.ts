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

/** The read that a pull request brings: the run of `Screen`, its core and the names of its snapshots. */
export const readSchema = z.object({ run: z.number().int().positive(), core: z.string().min(1), date: z.string().min(1), names: z.array(z.string().min(1)).min(1), total: z.number().int().positive() });
/** The type of a read. */
export type StampRead = z.infer<typeof readSchema>;

/** This function gives the read of `run` in the snapshots, or `undefined` when no snapshot has a stamp of that run. */
export function readOfRun(files: readonly SnapshotFile[], run: number): StampRead | undefined {
  const stamped = files.flatMap((f) => {
    const { verified } = parseSnapshot(f.text, f.name);
    return verified?.run === run ? [{ name: f.name, verified }] : [];
  });
  const first = stamped[0]?.verified;
  if (first === undefined) return undefined;
  return { run, core: first.core, date: first.date, names: stamped.map((s) => s.name), total: files.length };
}

/** This function gives the title and the text of the pull request. */
export function requestText(repo: string, read: StampRead): { readonly title: string; readonly body: string } {
  return {
    title: `docs(research): the verdict stamps of the read on core ${read.core}`,
    body: [
      `The run [${read.run}](https://github.com/${repo}/actions/runs/${read.run}) of \`Screen\` read the verdict snapshots on core ${read.core} (${read.date}).`,
      `${read.names.length} of ${read.total} snapshots get its stamp. Each one has the same rows as before, and only the line \`verified\` changes.`,
      ...[read.names.map((n) => `- \`${n}\``).join("\n")],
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

/**
 * This function gives the operations on the pull request of the stamps as typed calls.
 *
 * - `stamps.request`: it opens a draft pull request for the branch, or it writes the new read into the open one. Thus the repository has at most one.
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
  return { name: "stamps", procedures: [request] };
}

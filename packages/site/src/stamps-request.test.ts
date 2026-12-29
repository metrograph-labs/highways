import { startCapture } from "@mark1russell7/rigor-testkit/otel-active";
import { callerOf } from "@procedures/client/browser";
import type { Exchange, Reply } from "polite-crawler/api";
import { HostScheduler, type Clock } from "polite-crawler/politeness";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NOTICE_TITLE, readOfRun, requestText, STAMPS_BRANCH, stampsModule, type StampRead } from "./stamps-request.ts";

const { capture: telemetry, stop } = startCapture();
beforeEach(() => telemetry.reset());
afterAll(async () => {
  stop();
  await telemetry.shutdown();
});

/** The clock of the tests. A wait between two requests takes no time. */
let time = 0;
const clock: Clock = {
  now: () => time,
  sleep: (ms) => {
    time += ms;
    return Promise.resolve();
  },
};

const TOKEN = "a-made-up-token";
const REPO = "an-owner/a-repo";
const READ: StampRead = { run: 300, core: "0.25.0", date: "2026-12-30", names: ["screen-v1-router.json", "screen-v1-whole.json"], total: 2 };

interface Pull {
  number: number;
  html_url: string;
  draft: boolean;
  title: string;
  body: string;
  head: string;
  base: string;
  state: string;
}

/** This function makes a GitHub with its pull requests in memory. `refuse` gives the reply of a method in place of the usual one. */
function fakeGitHub(refuse: Readonly<Record<string, { readonly status: number; readonly body: unknown }>> = {}) {
  const pulls: Pull[] = [];
  const seen: Exchange[] = [];
  const answer = (status: number, body: unknown): Reply => ({ status, statusText: "", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const transport = (e: Exchange): Promise<Reply> => {
    seen.push(e);
    const other = refuse[e.method];
    if (other !== undefined) return Promise.resolve(answer(other.status, other.body));
    const url = new URL(e.url);
    if (e.method === "GET") {
      const { state, head, base } = Object.fromEntries(url.searchParams);
      return Promise.resolve(answer(200, pulls.filter((p) => p.state === state && `an-owner:${p.head}` === head && p.base === base)));
    }
    const input = JSON.parse(e.body ?? "{}") as Pull;
    if (e.method === "POST") {
      const number = pulls.length + 1;
      const pull = { ...input, number, html_url: `https://github.com/${REPO}/pull/${number}`, state: "open" };
      pulls.push(pull);
      return Promise.resolve(answer(201, pull));
    }
    return Promise.resolve(answer(200, Object.assign(pulls.find((p) => url.pathname.endsWith(`/${p.number}`))!, input)));
  };
  const call = callerOf(stampsModule({ pace: { scheduler: new HostScheduler(clock, 1), now: clock.now }, transport, api: "https://api.example/", token: TOKEN }));
  return { pulls, seen, request: (read: StampRead) => call(["stamps", "request"], { repo: REPO, read }) as Promise<{ action: string; number: number; url: string }> };
}

/** This function gives the text of a small snapshot, with the stamp of `run` when there is one. */
const snapshot = (run?: number): string =>
  JSON.stringify({ set: "screen-v1", step: "router", base: "shared", level: 0.05, run: 100, commit: "a".repeat(40), date: "2026-11-13", core: "0.18.0", ...(run === undefined ? {} : { verified: { core: "0.25.0", run, commit: "b".repeat(40), date: "2026-12-30" } }), rows: [] });

describe("the read of a run", () => {
  it("counts only the snapshots with the stamp of that run", () => {
    const files = [
      { name: "a.json", text: snapshot(300) },
      { name: "b.json", text: snapshot(200) },
      { name: "c.json", text: snapshot() },
    ];
    expect(readOfRun(files, 300)).toEqual({ run: 300, core: "0.25.0", date: "2026-12-30", names: ["a.json"], total: 3 });
    expect(readOfRun(files, 999)).toBeUndefined();
  });
});

describe("the read of a run with new snapshots", () => {
  it("names a snapshot whose rows come from the run, also when no snapshot has only its stamp", () => {
    const files = [{ name: "a.json", text: snapshot() }, { name: "b.json", text: snapshot(300) }];
    expect(readOfRun(files, 100)).toEqual({ run: 100, core: "0.18.0", date: "2026-11-13", names: [], fresh: ["a.json", "b.json"], total: 2 });
    expect(readOfRun(files, 300)).toEqual({ run: 300, core: "0.25.0", date: "2026-12-30", names: ["b.json"], total: 2 });
  });

  it("gives a draft whose text names the new snapshots and the work of the person", async () => {
    const github = fakeGitHub();
    await github.request({ ...READ, names: ["screen-v1-router.json"], fresh: ["screen-v1-highway.json"] });
    expect(github.pulls[0]).toMatchObject({ draft: true });
    for (const text of ["1 of 2 snapshots are new", "- `screen-v1-highway.json`", "docs/research/CATALOG.md"]) expect(github.pulls[0]!.body).toContain(text);
    await expect(github.request({ ...READ, names: [] })).rejects.toThrow();
  });
});

/** This function makes the issues of a GitHub in memory, and the typed call of the notice. */
function fakeIssues() {
  const issues: { number: number; html_url: string; title: string; body: string; state: string; assignees?: string[]; comments: { body: string }[]; pull_request?: object }[] = [];
  const pageOf = <T>(url: URL, all: readonly T[]): T[] => {
    const [size, page] = [Number(url.searchParams.get("per_page") ?? 30), Number(url.searchParams.get("page") ?? 1)];
    return all.slice(size * (page - 1), size * page);
  };
  const transport = (e: Exchange): Promise<Reply> => {
    const url = new URL(e.url);
    const at = /\/issues\/(\d+)\/comments$/u.exec(url.pathname)?.[1];
    const input = JSON.parse(e.body ?? "{}") as { title: string; body: string; assignees?: string[] };
    let body: unknown;
    if (at !== undefined) {
      const { comments } = issues.find((i) => i.number === Number(at))!;
      if (e.method === "POST") comments.push(input);
      body = e.method === "POST" ? input : pageOf(url, comments);
    } else if (e.method === "POST") {
      const number = issues.length + 1;
      body = { ...input, number, html_url: `https://github.com/${REPO}/issues/${number}`, state: "open", comments: [] };
      issues.push(body as (typeof issues)[number]);
    } else body = pageOf(url, issues.filter((i) => i.state === url.searchParams.get("state")));
    return Promise.resolve({ status: 200, statusText: "", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  };
  const call = callerOf(stampsModule({ pace: { scheduler: new HostScheduler(clock, 1), now: clock.now }, transport, api: "https://api.example", token: TOKEN }));
  return { issues, notice: (run: number, assignee?: string) => call(["stamps", "notice"], { repo: REPO, run, jobs: ["stamps", "land"], ...(assignee === undefined ? {} : { assignee }) }) as Promise<{ action: string; number: number }> };
}

describe("the notice of a failed read", () => {
  it("opens one issue, gives each later run one comment, and tells no run two times", async () => {
    const github = fakeIssues();
    github.issues.push({ number: 1, html_url: "", title: NOTICE_TITLE, body: "", state: "open", comments: [], pull_request: {} });
    expect(await github.notice(300, "an-owner")).toMatchObject({ action: "opened", number: 2 });
    expect(await github.notice(300)).toMatchObject({ action: "known", number: 2 });
    expect(await github.notice(400)).toMatchObject({ action: "added", number: 2 });
    expect(await github.notice(400)).toMatchObject({ action: "known", number: 2 });
    // The id 30 is the start of the id 300, and it is another run.
    expect(await github.notice(30)).toMatchObject({ action: "added", number: 2 });
    const [, issue] = github.issues;
    expect(issue).toMatchObject({ title: NOTICE_TITLE, assignees: ["an-owner"] });
    expect(issue!.body).toContain("`stamps`, `land`");
    expect(issue!.comments).toHaveLength(2);
    issue!.state = "closed";
    expect(await github.notice(500)).toMatchObject({ action: "opened", number: 3 });
    const spans = await telemetry.spans();
    expect(spans.filter((s) => s.name === "stamps.notice")).toHaveLength(6);
    expect((await telemetry.logRecords()).filter((l) => l.attributes["stamps.action"] === "opened")).toHaveLength(2);
  });
});

describe("the notice of a failed read on a large list", () => {
  it("finds the open issue and its comment behind the first page", async () => {
    const github = fakeIssues();
    for (let number = 1; number <= 130; number++) github.issues.push({ number, html_url: "", title: `Request ${number}`, body: "", state: "open", comments: [], pull_request: {} });
    expect(await github.notice(300)).toMatchObject({ action: "opened", number: 131 });
    expect(await github.notice(301)).toMatchObject({ action: "added", number: 131 });
    github.issues[130]!.comments.unshift(...Array.from({ length: 120 }, () => ({ body: "a note" })));
    expect(await github.notice(301)).toMatchObject({ action: "known", number: 131 });
    expect(github.issues).toHaveLength(131);
  });
});

describe("the pull request of the stamps (STAMP-PR)", () => {
  it("is a draft of the branch against main, and its text names the run, the core and each snapshot", async () => {
    const github = fakeGitHub();
    expect(await github.request(READ)).toEqual({ action: "opened", number: 1, url: `https://github.com/${REPO}/pull/1` });
    expect(github.pulls).toHaveLength(1);
    expect(github.pulls[0]).toMatchObject({ draft: true, head: STAMPS_BRANCH, base: "main", ...requestText(REPO, READ) });
    for (const text of ["actions/runs/300", "0.25.0", "2 of 2", ...READ.names]) expect(github.pulls[0]!.body).toContain(text);
  });

  it("stays one pull request after a second read, which gives it the new text", async () => {
    const github = fakeGitHub();
    await github.request(READ);
    expect(await github.request({ ...READ, run: 400, core: "0.26.0" })).toMatchObject({ action: "updated", number: 1 });
    expect(github.pulls).toHaveLength(1);
    expect(github.pulls[0]!.title).toContain("0.26.0");
    expect(github.pulls[0]!.body).toContain("actions/runs/400");
    expect(github.pulls[0]!.draft).toBe(true);
  });

  it("is a new one after a person merged or closed the last one", async () => {
    const github = fakeGitHub();
    await github.request(READ);
    github.pulls[0]!.state = "closed";
    expect(await github.request({ ...READ, run: 400 })).toMatchObject({ action: "opened", number: 2 });
  });

  it("fails with the reason of GitHub when the token cannot open it, and no record has the token", async () => {
    const github = fakeGitHub({ POST: { status: 403, body: { message: "GitHub Actions is not permitted to create or approve pull requests." } } });
    const error = await github.request(READ).then(
      () => undefined,
      (e: unknown) => String(e),
    );
    expect(error).toContain("not permitted to create");
    const logs = await telemetry.logRecords();
    expect(logs.map((l) => l.severityText?.toUpperCase())).toContain("ERROR");
    const spans = await telemetry.spans();
    expect(JSON.stringify([error, logs.map((l) => [l.body, l.attributes]), spans.map((s) => [s.name, s.attributes, s.events])])).not.toContain(TOKEN);
  });

  it("refuses a reply that is not a list of pull requests", async () => {
    const github = fakeGitHub({ GET: { status: 200, body: {} } });
    await expect(github.request(READ)).rejects.toThrow();
    expect(github.pulls).toEqual([]);
  });

  it("makes a span and a duration for the call, and a child span for each request", async () => {
    const github = fakeGitHub();
    await github.request(READ);
    expect(github.seen.map((e) => e.method)).toEqual(["GET", "POST"]);
    const spans = await telemetry.spans();
    const parent = spans.find((s) => s.name === "stamps.request")!;
    expect(spans.filter((s) => s.parentSpanContext?.spanId === parent.spanContext().spanId)).toHaveLength(2);
    expect((await telemetry.metricPoints()).map((p) => p.name)).toContain("stamps.call.duration");
  });
});

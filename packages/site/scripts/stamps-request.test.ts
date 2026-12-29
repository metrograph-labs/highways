// The path of a read from the artifact of `Screen` to a draft pull request, on a repository in a temporary folder and a GitHub of the test.
// The test starts the two scripts and the git commands of the job `stamps-pr` in the same sequence.
import { execFile, execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseSnapshot, stampText } from "../src/results-data.ts";
import { RESULT_FILES, snapshotFiles } from "../src/results-files.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
/** A run id that is later than each committed read. */
const RUN = 9_000_000_000_000;
const REPO = "an-owner/a-repo";
const TOKEN = "a-made-up-token";
// A git hook sets variables such as GIT_DIR. They point to the repository of the hook, not to the temporary repository.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT")));

interface Pull {
  number: number;
  html_url: string;
  state: string;
  head: string;
  body: string;
  draft: boolean;
}

let dir = "";
let work = "";
let server: Server;
let pulls: Pull[] = [];
/** The `authorization` header of each request. */
let auth: (string | undefined)[] = [];
const git = (cwd: string, ...args: string[]): string => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...args], { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
/** This function starts a script of the job. The GitHub of the test is in this process, so the start does not block it. */
const script = async (name: string, ...args: string[]): Promise<string> => {
  const { port } = server.address() as AddressInfo;
  const { stdout } = await promisify(execFile)(process.execPath, [join(ROOT, "packages/site/scripts", name), ...args], { cwd: work, env: { ...env, GH_TOKEN: TOKEN, GITHUB_REPOSITORY: REPO, GITHUB_API_URL: `http://127.0.0.1:${port}` }, encoding: "utf8" });
  return stdout;
};

/** This function writes the artifact of a full read. `edit` changes the text of one file, as a read of other rows does. */
function artifact(run: number, edit: (text: string) => string = (text) => text): string {
  const out = join(dir, `stamps-${run}`);
  mkdirSync(out);
  snapshotFiles(ROOT).forEach((f, i) => {
    const s = parseSnapshot(f.text, f.name);
    const text = stampText(f.text, s, { ...s, run, commit: "c".repeat(40), date: "2027-01-01", core: "0.99.0" });
    writeFileSync(join(out, f.name), i === 0 ? edit(text) : text);
  });
  return out;
}

/** This function does the steps of the job `stamps-pr` after a read. */
async function job(run: number): Promise<string> {
  git(work, "checkout", "-q", "--detach", "main");
  await script("stamps-land.ts", artifact(run));
  git(work, "commit", "-q", "-m", `docs(research): the verdict stamps of run ${run}`, "--", RESULT_FILES.verdicts);
  git(work, "push", "-q", "--force", "origin", "HEAD:refs/heads/stamps/verdicts");
  return script("stamps-request.ts", String(run));
}

beforeEach(async () => {
  pulls = [];
  auth = [];
  server = createServer((req, res) => {
    let text = "";
    req.on("data", (chunk: Buffer) => (text += chunk.toString("utf8")));
    req.on("end", () => {
      auth.push(req.headers.authorization);
      const reply = (status: number, body: unknown): void => void res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
      if (req.method === "GET") return reply(200, pulls.filter((p) => p.state === "open"));
      const input = JSON.parse(text) as Pull;
      if (req.method === "PATCH") return reply(200, Object.assign(pulls.find((p) => req.url?.endsWith(`/${p.number}`))!, input));
      const number = pulls.length + 1;
      pulls.push({ ...input, number, state: "open", html_url: `https://github.com/${REPO}/pull/${number}` });
      return reply(201, pulls.at(-1));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  dir = mkdtempSync(join(tmpdir(), "stamps-request-"));
  work = join(dir, "work");
  git(dir, "init", "-q", "--bare", "origin.git");
  mkdirSync(join(work, RESULT_FILES.verdicts), { recursive: true });
  git(work, "init", "-q", "-b", "main");
  git(work, "remote", "add", "origin", join(dir, "origin.git"));
  for (const f of snapshotFiles(ROOT)) cpSync(join(ROOT, RESULT_FILES.verdicts, f.name), join(work, RESULT_FILES.verdicts, f.name));
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", "main");
});

afterEach(async () => {
  await new Promise((done) => server.close(done));
  rmSync(dir, { recursive: true, force: true });
});

describe("the job of the pull request of the stamps (STAMP-PR)", () => {
  it("opens one draft, and the next read writes the branch and the text again", async () => {
    const count = snapshotFiles(ROOT).length;
    expect(await job(RUN)).toContain(`is opened with ${count} stamps`);
    expect(await job(RUN + 1)).toContain(`is updated with ${count} stamps`);
    expect(pulls).toHaveLength(1);
    expect(pulls[0]).toMatchObject({ draft: true, head: "stamps/verdicts" });
    expect(pulls[0]!.body).toContain(`actions/runs/${RUN + 1}`);
    // The branch has one commit after main, and each changed line is a stamp.
    expect(git(work, "rev-list", "--count", "main..origin/stamps/verdicts")).toBe("1");
    const lines = git(work, "diff", "--unified=0", "main", "origin/stamps/verdicts").split("\n").filter((l) => /^[+-](?![+-])/u.test(l));
    expect(lines.filter((l) => l.startsWith("+"))).toHaveLength(count);
    expect(lines.filter((l) => !/^[+-] {2}"verified": /u.test(l))).toEqual([]);
    expect(new Set(auth)).toEqual(new Set([`Bearer ${TOKEN}`]));
  }, 60_000);

  it("stops before the branch when a read has other rows, and writes no file", async () => {
    const before = snapshotFiles(work);
    const other = artifact(RUN, (text) => text.replace(/"stratified":[^,]+,/u, '"stratified":12345,'));
    await expect(script("stamps-land.ts", other)).rejects.toThrow(/a line that is not the stamp differs/u);
    expect(snapshotFiles(work)).toEqual(before);
    expect(pulls).toEqual([]);
  }, 60_000);

  it("opens nothing when no committed snapshot has a stamp of the run", async () => {
    await expect(script("stamps-request.ts", String(RUN))).rejects.toThrow(/No snapshot has a stamp of run/u);
    expect(pulls).toEqual([]);
  }, 60_000);

  it("gives the count of the changed snapshots to the workflow", async () => {
    const output = join(dir, "output");
    writeFileSync(output, "");
    env["GITHUB_OUTPUT"] = output;
    try {
      await script("stamps-land.ts", artifact(RUN));
    } finally {
      delete env["GITHUB_OUTPUT"];
    }
    expect(readFileSync(output, "utf8")).toBe(`changed=${snapshotFiles(ROOT).length}\n`);
  }, 60_000);
});

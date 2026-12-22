// The gate of the private names. The shared CI looks for private names in the files, in the commit messages and in the pull request.
// It reads the names from two secrets. A caller that does not pass the secrets gets a check with no read, and the check stays green.
// The tests start the check on a small repository with a made-up name.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test, type TestContext } from "node:test";

const ROOT = resolve(import.meta.dirname, "../..");
const CLI = join(ROOT, "node_modules/@mark1russell7/conventions/build/cli.js");
/** A made-up private name. The pattern has a space, so a plain word of the code does not match it. */
const PATTERN = "Zorble Desk";

/** This function makes a small repository with one commit on main, and gives a function that starts git in it. */
function repository(t: TestContext): { dir: string; git: (...args: string[]) => string; check: () => { status: number | null; text: string } } {
  const dir = mkdtempSync(join(tmpdir(), "private-names-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  // The tests do not read the settings of the user: no hook and no list of the computer.
  const env = { PATH: process.env["PATH"], HOME: dir, GIT_CONFIG_GLOBAL: join(dir, ".none"), GIT_CONFIG_NOSYSTEM: "1", CI: "true" };
  const git = (...args: string[]): string => execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args], { cwd: dir, env, encoding: "utf8" });
  git("init", "-q", "-b", "main");
  writeFileSync(join(dir, "package.json"), '{ "name": "small", "private": true }\n');
  git("add", "package.json");
  git("commit", "-q", "-m", "the first commit");
  git("switch", "-q", "-c", "change");
  const check = (): { status: number | null; text: string } => {
    const r = spawnSync(process.execPath, [CLI, "pre-push", "--base", "main"], { cwd: dir, env: { ...env, CONVENTIONS_PRIVATE_PATTERNS: PATTERN }, encoding: "utf8" });
    return { status: r.status, text: r.stdout + r.stderr };
  };
  return { dir, git, check };
}

test("a change without a private name passes", (t) => {
  const { dir, git, check } = repository(t);
  writeFileSync(join(dir, "notes.md"), "A desk.\n");
  git("add", "notes.md");
  git("commit", "-q", "-m", "a note of a desk");
  const { status, text } = check();
  assert.equal(status, 0, text);
});

test("a private name in a file fails, and the output does not show the name", (t) => {
  const { dir, git, check } = repository(t);
  writeFileSync(join(dir, "notes.md"), `A route for ${PATTERN}.\n`);
  git("add", "notes.md");
  git("commit", "-q", "-m", "a note");
  const { status, text } = check();
  assert.equal(status, 1, text);
  assert.ok(text.includes("notes.md:1"), text);
  assert.ok(!text.includes(PATTERN), "the output hides the name");
});

test("a private name in a commit message fails, and the output does not show the name", (t) => {
  const { dir, git, check } = repository(t);
  writeFileSync(join(dir, "notes.md"), "A desk.\n");
  git("add", "notes.md");
  git("commit", "-q", "-m", `a route for ${PATTERN}`);
  const { status, text } = check();
  assert.equal(status, 1, text);
  assert.ok(!text.includes(PATTERN), "the output hides the name");
});

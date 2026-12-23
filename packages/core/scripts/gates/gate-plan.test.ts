import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { GATES, dataOf, inputsOf, inputsOfEach, lockReason, onlyPins, planOf, programsOf, type Gate, type LockReader } from "./gate-plan.ts";

const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..", "..", "..", "..");
const WORKFLOWS = join(ROOT, ".github/workflows");
const read = (name: string): string => readFileSync(join(WORKFLOWS, name), "utf8");
const IDS = GATES.map(({ id }) => id);
const noLock = (): undefined => undefined;

/** The walk reads each script and each module of the gates, so the tests start it one time. */
const INPUTS = inputsOfEach();

/** This function gives the gates that a change of these paths starts. */
const started = (...changed: string[]): string[] => [...planOf(changed, noLock, INPUTS)].flatMap(([id, reason]) => (reason === undefined ? [] : [id]));

/** This function gives the text of one job of a workflow. */
const jobOf = (text: string, id: string): string => new RegExp(`^ {2}${id}:\\n((?: {3,}.*\\n|\\n)*)`, "m").exec(`${text}\n`)?.[1] ?? "";

describe("the programs and the data of a gate", () => {
  it("reads each script that a workflow starts, and no comment and no script of another package", () => {
    const text = "# node packages/core/scripts/a.ts\n  run: |\n    node packages/core/scripts/b.ts --x\n    cd packages/core\n    node scripts/gates/c.ts\n    node packages/site/scripts/d.ts\n";
    expect(programsOf(text)).toEqual(["packages/core/scripts/b.ts", "packages/core/scripts/gates/c.ts"]);
  });

  it("reads each path of the data in a string, and no comment", () => {
    const source = '// "./data/a.json"\nconst b = new URL("./data/b/c.json.gz", import.meta.url);\nconst d = "scripts/data/d.json";\nconst e = here("../data/e");\n';
    expect(dataOf(source)).toEqual(["b/c.json.gz", "d.json", "e"].map((path) => `packages/core/scripts/data/${path}`));
  });
});

describe("the plan of the gates", () => {
  it.each([
    ["packages/core/src/routers/sections.ts", ["sections-gate", "heap", "xplat", "screen", "join-cost"]],
    ["packages/core/src/strategies/builtins.ts", ["sections-gate", "heap", "xplat", "screen"]],
    // The registry of the screen does not have this router.
    ["packages/core/src/routers/repel/index.ts", ["heap", "xplat"]],
    ["packages/core/src/visibility.ts", ["sections-gate", "heap", "xplat", "screen", "search-work", "join-cost"]],
    ["packages/core/src/highways/search/index.ts", ["heap", "xplat", "screen", "search-objective", "search-work"]],
    ["packages/core/scripts/gates/pair-confirm.ts", ["sections-gate", "xplat"]],
    ["packages/core/scripts/data/sections-gate/aa-pool.json", ["sections-gate"]],
    ["packages/core/scripts/data/heap/budgets.json", ["heap"]],
    ["packages/core/scripts/data/scale/moved.json", ["scale"]],
    ["packages/core/scripts/data/xplat/new.json.gz", ["heap", "xplat"]],
    ["packages/core/scripts/screen.ts", ["screen"]],
    ["corpus/screen-v1/corpus.json", ["screen"]],
    [".github/workflows/scale.yml", ["scale"]],
    [".github/workflows/screen-run.yml", ["screen"]],
  ])("starts the gates that read %s", (path, gates) => {
    expect(started(path)).toEqual(gates);
  });

  it("starts each gate for its own workflow file, and for its programs", () => {
    for (const gate of GATES) for (const path of gate.workflows) expect(started(path), path).toEqual([gate.id]);
  });

  it("starts no gate for a known path that no gate reads", () => {
    const paths = ["README.md", "docs/ROADMAP.md", "packages/site/src/main.ts", "packages/core/src/routers/fan.test.ts", "packages/core/package.json", ".changeset/a.md", ".github/workflows/ci.yml", "renovate.json", "pnpm-lock.yaml"];
    for (const path of paths) expect(started(path), path).toEqual([]);
  });

  it("starts each gate for a path that it does not know, and for the files of the plan", () => {
    for (const path of ["tools/build.wasm", ".gitattributes", "packages/new/src/index.ts", "packages/core/src/routers/table.json", ".github/workflows/gates.yml", "packages/core/scripts/gates/gate-plan.ts", "packages/core/scripts/gates/scope.ts"]) {
      expect(started("README.md", path), path).toEqual(IDS);
    }
  });

  it("starts a gate whose walk fails, and tells the cause", () => {
    const root = mkdtempSync(join(tmpdir(), "gate-plan-"));
    mkdirSync(join(root, ".github/workflows"), { recursive: true });
    writeFileSync(join(root, ".github/workflows/a.yml"), "run: node scripts/gone.ts\n");
    writeFileSync(join(root, ".github/workflows/b.yml"), "run: echo\n");
    const gates: Gate[] = ["a", "b", "c"].map((id) => ({ id, workflows: [`.github/workflows/${id}.yml`] }));
    const plan = planOf(["README.md"], noLock, inputsOfEach(root, gates), gates);
    expect(plan.get("a")).toMatch(/walk failed.*no file/);
    expect(plan.get("b")).toMatch(/walk failed.*names no program/);
    expect(plan.get("c")).toMatch(/walk failed.*ENOENT/);
  });

  it("gives only inputs that exist, and each `within` holds an input", () => {
    for (const gate of GATES) {
      const { files } = inputsOf(gate);
      for (const file of files) expect(existsSync(join(ROOT, file)), `${gate.id}: ${file}`).toBe(true);
      for (const start of gate.within ?? []) expect(files.some((file) => file.startsWith(start)), `${gate.id}: ${start}`).toBe(true);
    }
  });
});

describe("a change of the lockfile", () => {
  type Lock = Parameters<LockReader["closureChange"]>[0];
  /** This reader takes a JSON text with the version of each package. It compares the packages of the core. */
  const reader: LockReader = {
    parsePnpmLock: (text) => ({ importers: new Map([["packages/core", { packages: JSON.parse(text) as string[] }]]) }),
    closureChange: (before, after) => {
      const keys = (lock: Lock): readonly string[] => lock.importers.get("packages/core")!.packages;
      return { settings: [], packages: keys(after).filter((key) => !keys(before).includes(key)).map((purl) => ({ purl })) };
    },
  };
  const before = JSON.stringify(["@a/route@1.0.0", "tool@1.0.0"]);

  it("starts a gate only when it changes a package that the gate imports", () => {
    expect(lockReason(reader, before, JSON.stringify(["@a/route@1.0.0", "tool@2.0.0"]), ["@a/route"])).toBeUndefined();
    expect(lockReason(reader, before, JSON.stringify(["@a/route@1.1.0", "tool@1.0.0"]), ["@a/route"])).toBe("@a/route@1.1.0 in pnpm-lock.yaml");
    expect(lockReason(reader, before, "[]", [])).toBeUndefined();
  });

  it("starts the gate with no reader, with a text that the reader cannot read, and with a package that the lockfile does not have", () => {
    expect(lockReason(undefined, before, before, ["@a/route"])).toMatch(/no reader/);
    expect(lockReason(reader, before, "not a lockfile", ["@a/route"])).toMatch(/reader failed/);
    expect(lockReason(reader, before, before, ["@a/other"])).toMatch(/reader failed/);
  });

  it("goes to the gates that read the packages only", () => {
    const plan = planOf(["pnpm-lock.yaml"], (packages) => (packages.includes("@mark1russell7/predicates") ? "predicates" : undefined), INPUTS);
    expect([...plan].flatMap(([id, reason]) => (reason === undefined ? [] : [id]))).toEqual(["sections-gate", "heap"]);
  });
});

describe("a change of the pins of gates.yml", () => {
  const pin = (sign: string, name: string, digit: string): string => `${sign}      - uses: ${name}@${digit.repeat(40)} # main`;

  it("is a change of the pins only when each action stays", () => {
    const diff = ["--- a/x.yml", "+++ b/x.yml", "@@ -1 +1 @@", pin("-", "a/b/c", "1"), pin("+", "a/b/c", "2")];
    expect(onlyPins(diff.join("\n"))).toBe(true);
    expect(onlyPins([...diff, "+    if: false"].join("\n"))).toBe(false);
    expect(onlyPins([...diff, pin("+", "a/b/d", "2")].join("\n"))).toBe(false);
    expect(onlyPins([pin("-", "a/b/c", "1"), "+      - uses: a/b/c@main"].join("\n"))).toBe(false);
    expect(onlyPins("")).toBe(false);
  });
});

describe("the workflow gates.yml", () => {
  const gates = read("gates.yml");
  /** The checks that the ruleset of main requires from the gates. */
  const required = ["Sections gate OK", "Xplat OK", "Screen OK", "Scale OK", "Search objective OK", "Search work OK"];

  it("calls the workflow of each gate, when the plan names it", () => {
    expect(gates).toContain("run: node packages/core/scripts/gates/gate-plan.ts\n");
    for (const { id, workflows } of GATES) {
      const job = jobOf(gates, id);
      expect(job, id).toContain(`if: contains(needs.changes.outputs.gates, '${id}')`);
      expect(job, id).toContain(`uses: ./${workflows[0]!}\n`);
      // The condition looks for the id in a text, so no id is a part of another id.
      expect(IDS.filter((other) => other.includes(id))).toEqual([id]);
    }
  });

  it("starts nothing on a draft, and starts when the pull request is ready", () => {
    expect(gates).toContain("types: [opened, synchronize, reopened, ready_for_review]");
    expect(jobOf(gates, "changes")).toContain("if: ${{ !github.event.pull_request.draft }}");
    expect(gates).toContain("cancel-in-progress: true");
  });

  it("writes each check of the ruleset, and the required check waits for each gate", () => {
    const names = [...gates.matchAll(/^ {4}name: (.*)$/gm)].map((m) => /'([\w ]+ OK)' \}\}$/.exec(m[1]!)?.[1] ?? m[1]!);
    expect(names.sort()).toEqual([...required].sort());
    const guard = jobOf(gates, "sections-gate-ok");
    expect(guard).toContain("name: ${{ github.event.pull_request.draft && 'The gates wait for ready' || 'Sections gate OK' }}");
    expect(guard).toContain("if: ${{ !cancelled() && !github.event.pull_request.draft }}");
    const needs = /needs: \[(.*)\]/.exec(guard)![1]!.split(", ");
    for (const id of IDS) expect(needs.includes(id) || needs.includes(`${id}-ok`), id).toBe(true);
    for (const id of ["changes", "sections-gate", "heap"]) expect(guard).toContain(`"${id}": `);
    expect(guard).toContain('"result": "${{ needs.changes.result }}"');
  });

  it("is the only workflow that writes these checks, and the only one that starts a gate for a pull request", () => {
    for (const file of readdirSync(WORKFLOWS).filter((name) => name.endsWith(".yml") && name !== "gates.yml")) {
      for (const name of required) expect(read(file), file).not.toMatch(new RegExp(`name:.*${name}`));
    }
    for (const { workflows } of GATES) expect(read(workflows[0]!.split("/").pop()!)).not.toMatch(/^ {2}pull_request:/m);
  });

  // A called workflow gets no more rights than its caller. A job that asks for more stops the run before it starts, so no gate and no check runs.
  it("gives each gate the rights that its jobs ask for", () => {
    for (const { id, workflows } of GATES) {
      const caller = jobOf(gates, id);
      const asked = [...read(workflows[0]!.split("/").pop()!).matchAll(/^ {2,6}([\w-]+: (?:read|write))$/gm)].map((m) => m[1]!);
      for (const right of asked) expect(caller, `${id}: ${right}`).toContain(right);
    }
  });

  it("does not share a concurrency group with a gate", () => {
    const groups = ["gates.yml", ...GATES.map(({ workflows }) => workflows[0]!.split("/").pop()!)].flatMap((file) => /^ {2}group: ([\w-]+?)-?(?=\$|$)/m.exec(read(file))?.[1] ?? (read(file).includes("github.workflow }}") ? "" : []));
    expect(groups).not.toContain("");
    expect(new Set(groups).size).toBe(groups.length);
  });
});

describe("the workflow screen-run.yml", () => {
  it("declares each input that it reads, and screen.yml gives each one", () => {
    const run = read("screen-run.yml");
    const declared = [...run.matchAll(/^ {6}([\w-]+):\n {8}type: string$/gm)].map((m) => m[1]!).sort();
    const used = [...new Set([...run.matchAll(/inputs\.([\w-]+)/g)].map((m) => m[1]!))].sort();
    expect(declared).toEqual(used);
    const given = [...jobOf(read("screen.yml"), "screen").matchAll(/^ {6}([\w-]+): \$\{\{ inputs\.([\w-]+) \}\}$/gm)];
    expect(given.map((m) => m[1]).sort()).toEqual(declared);
    for (const [, name, input] of given) expect(input).toBe(name);
  });
});

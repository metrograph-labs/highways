// The timed gates that a pull request needs. The job `changes` of `.github/workflows/gates.yml` starts this script on the merge commit.
// The inputs of a gate are the files that its programs load, so no hand list says what a gate reads:
// - The programs are the scripts that the workflow of the gate names. `importClosure` of `scope.ts` walks their imports.
// - The data are the paths under `scripts/data` that the walked scripts name in a string.
// - A change of the lockfile is an input when it changes a package that the walked files import (`lockReason`).
// Some gates judge one part of the core, and each router is below them. Their field `within` cuts the walked files to that part.
// The plan fails closed. A changed path that no gate reads and that no class of `KNOWN` holds starts each gate. A walk that fails starts its gate.
// With `--list`, the script writes the inputs of each gate. With two commits, it writes the plan for the change between them.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { importClosure } from "./scope.ts";

const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..", "..", "..", "..");
const CORE = "packages/core/";
const LOCK = "pnpm-lock.yaml";

/** One timed gate. Its id is the name of its job in `gates.yml`. */
export interface Gate {
  readonly id: string;
  /** The workflow files of the gate. The first one is the file that `gates.yml` calls. */
  readonly workflows: readonly string[];
  /** The start files that the workflow does not name as a path. */
  readonly entries?: readonly string[];
  /** The files that the gate reads and that the walk does not reach. A path that ends with `/` is a folder. */
  readonly files?: readonly string[];
  /** The programs whose data is not data of the gate. */
  readonly noData?: readonly string[];
  /** The start of each source path, script path and data path that can start the gate. Without it, each input can. */
  readonly within?: readonly string[];
  /** With true, a change of a package that the gate imports starts it. */
  readonly lock?: boolean;
}

const workflow = (name: string): string => `.github/workflows/${name}.yml`;

/** The timed gates of a pull request. */
export const GATES: readonly Gate[] = [
  // The walk starts at the measured router. `builtins.ts` holds its preset, and that file imports each router, so the walk does not start there.
  {
    id: "sections-gate",
    workflows: [workflow("sections-gate")],
    entries: [`${CORE}src/routers/sections.ts`],
    files: [`${CORE}src/strategies/builtins.ts`],
    lock: true,
  },
  { id: "heap", workflows: [workflow("heap")], lock: true },
  // The arm `xplat` of the flip reads the cells of the run only. The other arms read the data of the other gates.
  // A new version of a package starts no cell, and the weekly run of main reads it.
  { id: "xplat", workflows: [workflow("xplat")], noData: [`${CORE}scripts/gates/flip.ts`] },
  // The helpers of the time verdicts put nothing in a record of the screen.
  {
    id: "screen",
    workflows: [workflow("screen-run"), workflow("screen")],
    entries: [`${CORE}scripts/screen.ts`],
    files: ["corpus/"],
    within: [`${CORE}src/`, `${CORE}scripts/screen`, `${CORE}scripts/corpus-files.ts`],
  },
  // The screen of the gate compares two commits for five routers, for more than one hour. It starts for a change of the bench of the dense board only.
  { id: "scale", workflows: [workflow("scale")], within: [`${CORE}scripts/scale`, `${CORE}scripts/gates/parity.ts`, `${CORE}scripts/data/scale/`] },
  { id: "search-objective", workflows: [workflow("search-objective")], within: [`${CORE}src/highways/search/`, `${CORE}scripts/search-objective.ts`] },
  {
    id: "search-work",
    workflows: [workflow("search-work")],
    within: [
      `${CORE}src/highways/search/`,
      `${CORE}src/work.ts`,
      `${CORE}src/lane-order.ts`,
      `${CORE}src/visibility.ts`,
      `${CORE}src/bench/measures/bundles.ts`,
      `${CORE}scripts/search-work.ts`,
      `${CORE}scripts/gates/work-fit.ts`,
      `${CORE}scripts/gates/same-stops.ts`,
    ],
  },
  {
    id: "join-cost",
    workflows: [workflow("join-cost")],
    within: [`${CORE}src/visibility.ts`, `${CORE}src/free-regions.ts`, `${CORE}src/levels.ts`, `${CORE}src/routers/sections.ts`, `${CORE}scripts/join-cost.ts`],
  },
];

/** The workflow that starts this script and calls the gates. */
const CALLER = workflow("gates");

/** The files that decide the plan. A change of one of them starts each gate. */
const PLAN: readonly string[] = [CALLER, `${CORE}scripts/gates/gate-plan.ts`, `${CORE}scripts/gates/scope.ts`];

/** The classes of the paths that the plan knows. Such a path starts only the gates that read it. Any other path starts each gate. */
const KNOWN: readonly RegExp[] = [
  // Text, the tests, the site, the other workflows and the scripts of the repository. No gate loads them.
  /\.md$/,
  /\.test\.ts$/,
  /^(?:docs|notes|scripts|packages\/site|\.changeset|\.github)\//,
  // The code and the data of the core. The walk and the names in the scripts give the gates that read them.
  /^packages\/core\/(?:src|scripts|test)\/.*\.ts$/,
  /^packages\/core\/scripts\/data\//,
  /^packages\/core\/test\/api\//,
  // The settings of the tools. Node starts each program of a gate from its source, with no build. The lockfile holds the packages.
  /^(?:packages\/core\/)?(?:package\.json|LICENSE|tsconfig[\w.]*\.json|tsdown\.config\.ts|vitest\.config\.ts)$/,
  /^(?:pnpm-lock\.yaml|pnpm-workspace\.yaml|renovate\.json|ste\.config\.json|\.dependency-cruiser\.ts|\.gitignore)$/,
];

/** The known imports that the walk cannot read, by file. `sections-bisect.ts` loads the core of a worktree, and `screen.ts` loads the modules of a dispatch. */
const KNOWN_OPAQUE: Readonly<Record<string, number>> = { [`${CORE}scripts/sections-bisect.ts`]: 1, [`${CORE}scripts/screen.ts`]: 1 };

/** The inputs of a gate. */
export interface Inputs {
  /** The paths of the files, from the root of the repository. A path that ends with `/` is a folder. */
  readonly files: readonly string[];
  /** The npm packages that the files import, when a change of one of them starts the gate. */
  readonly packages: readonly string[];
}

/** This function gives the scripts of the core that a workflow starts. It leaves out the comments. */
export function programsOf(text: string): string[] {
  const code = text.replace(/^\s*#.*$/gm, "");
  return [...new Set([...code.matchAll(/(?<![\w./-])(?:packages\/core\/)?(scripts\/[\w./-]+\.ts)\b/g)].map((m) => CORE + m[1]!))];
}

/** This function gives the paths of `scripts/data` that a source text names in a string. It leaves out the comments. */
export function dataOf(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  return [...code.matchAll(/["'`](?:\.{1,2}\/|scripts\/)*data\/([\w./-]+)["'`]/g)].map((m) => `${CORE}scripts/data/${m[1]!}`);
}

/** This function tells if a path is a file of the list, or a file in a folder of the list. */
const holds = (list: readonly string[], path: string): boolean => list.some((entry) => path === entry || path.startsWith(entry.endsWith("/") ? entry : `${entry}/`));

/** This function gives the inputs of a gate. It throws an error when the walk fails, or when no program starts it. */
export function inputsOf(gate: Gate, root: string = ROOT): Inputs {
  const programs = [...new Set(gate.workflows.flatMap((file) => programsOf(readFileSync(resolve(root, file), "utf8"))))];
  if (programs.length === 0) throw new Error(`The workflow of ${gate.id} names no program.`);
  const starts = [...programs, ...(gate.entries ?? [])];
  const known = (files: readonly string[]): ReturnType<typeof importClosure> => importClosure(root, files, KNOWN_OPAQUE);
  const all = known(starts);
  const data = known(starts.filter((file) => !(gate.noData ?? []).includes(file)))
    .files.filter((file) => file.startsWith(`${CORE}scripts/`))
    .flatMap((file) => dataOf(readFileSync(resolve(root, file), "utf8")));
  const walked = [...all.files, ...data].filter((file) => gate.within === undefined || gate.within.some((start) => file.startsWith(start)));
  return { files: [...new Set([...walked, ...(gate.files ?? []), ...gate.workflows])].sort(), packages: gate.lock === true ? all.packages : [] };
}

/** The part of `@mark1russell7/package-id/lockfile` that this script uses. */
export interface LockReader {
  parsePnpmLock(text: string): PnpmLock;
  closureChange(before: PnpmLock, after: PnpmLock, roots: readonly string[]): { readonly settings: readonly string[]; readonly packages: readonly { readonly purl: string }[] };
}

/** The part of a lockfile that this script reads. */
interface PnpmLock {
  readonly importers: ReadonlyMap<string, { readonly packages: readonly string[] }>;
}

/** This function cuts a lockfile to the packages that a gate imports, so a tool of the core is not in the closure. */
function cut(lock: PnpmLock, names: readonly string[]): PnpmLock {
  const core = lock.importers.get("packages/core");
  if (core === undefined) throw new Error("The lockfile has no entry for packages/core.");
  const packages = core.packages.filter((key) => names.includes(key.slice(0, key.indexOf("@", 1))));
  if (packages.length !== names.length) throw new Error(`The lockfile holds ${packages.length} of the ${names.length} packages of the gate.`);
  return { ...lock, importers: new Map([["packages/core", { ...core, packages, links: [], fingerprint: "" }]]) };
}

/** This function gives the reason that a change of the lockfile starts a gate, or undefined. The gate starts with no reader, and after an error of the reader. */
export function lockReason(reader: LockReader | undefined, before: string, after: string, packages: readonly string[]): string | undefined {
  if (packages.length === 0) return undefined;
  if (reader === undefined) return `${LOCK}, with no reader of the lockfile`;
  try {
    const { settings, packages: changes } = reader.closureChange(cut(reader.parsePnpmLock(before), packages), cut(reader.parsePnpmLock(after), packages), ["packages/core"]);
    const first = [...settings, ...changes.map(({ purl }) => purl)][0];
    return first === undefined ? undefined : `${first} in ${LOCK}`;
  } catch (error) {
    return `${LOCK}, because the reader failed: ${String(error)}`;
  }
}

/** This function tells if a diff with no context changes only the pins of actions. Then each action has a new commit, and no action comes or goes. */
export function onlyPins(diff: string): boolean {
  const lines = diff.split("\n").filter((line) => /^[+-](?!--|\+\+)/.test(line));
  const pins = (sign: string): string[] => lines.flatMap((line) => (line.startsWith(sign) ? [/^.\s*(?:- )?uses: ([\w./-]+)@[0-9a-f]{40}(?: # .*)?$/.exec(line)?.[1] ?? ""] : [])).sort();
  const [before, after] = [pins("-"), pins("+")];
  return before.length > 0 && !before.includes("") && before.join(" ") === after.join(" ");
}

/** This function gives the inputs of each gate, in the order of the gates. A gate whose walk fails gets the cause. */
export const inputsOfEach = (root: string = ROOT, gates: readonly Gate[] = GATES): (Inputs | string)[] =>
  gates.map((gate) => {
    try {
      return inputsOf(gate, root);
    } catch (error) {
      return `the walk failed: ${String(error)}`;
    }
  });

/** This function gives the reason of each gate that a change starts. Each other gate gets undefined. The inputs are the result of `inputsOfEach` for the same gates. */
export function planOf(
  changed: readonly string[],
  lock: (packages: readonly string[]) => string | undefined,
  inputs: readonly (Inputs | string)[] = inputsOfEach(),
  gates: readonly Gate[] = GATES,
): Map<string, string | undefined> {
  const read = (path: string): boolean => inputs.some((found) => typeof found !== "string" && holds(found.files, path));
  const every = changed.find((path) => PLAN.includes(path)) ?? changed.find((path) => !read(path) && !KNOWN.some((known) => known.test(path)));
  return new Map(
    gates.map((gate, at) => {
      const found = inputs[at]!;
      if (typeof found === "string") return [gate.id, found];
      if (every !== undefined) return [gate.id, `${every} (each gate)`];
      return [gate.id, changed.find((path) => holds(found.files, path)) ?? (changed.includes(LOCK) ? lock(found.packages) : undefined)];
    }),
  );
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  if (process.argv.includes("--list")) {
    for (const gate of GATES) {
      const { files, packages } = inputsOf(gate);
      console.log([gate.id, ...files.map((file) => `  ${file}`), `  packages: ${packages.join(" ") || "none"}`].join("\n"));
    }
  } else {
    // HEAD is the merge commit of the pull request, and its first parent is the base.
    const [base = "HEAD^1", head = "HEAD"] = process.argv.slice(2);
    const git = (...args: string[]): string => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 2 ** 28 });
    // The jobs of the caller itself use its pins, so the run of this pull request reads a new pin with no gate.
    const pinned = onlyPins(git("diff", "--unified=0", base, head, "--", CALLER));
    const changed = git("diff", "--name-only", "--no-renames", base, head).split("\n").filter((path) => path !== "" && !(pinned && path === CALLER));
    const { LOCK_READER, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
    const reader = LOCK_READER !== undefined && existsSync(LOCK_READER) ? ((await import(pathToFileURL(LOCK_READER).href)) as LockReader) : undefined;
    const plan = [...planOf(changed, (packages) => lockReason(reader, git("show", `${base}:${LOCK}`), git("show", `${head}:${LOCK}`), packages))];
    const table = ["| Gate | Starts | Reason |", "|---|---|---|", ...plan.map(([id, reason]) => `| ${id} | ${reason === undefined ? "no" : "yes"} | ${reason ?? "No input changed."} |`)].join("\n");
    console.log(table);
    if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, `${table}\n`);
    if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `gates=${plan.flatMap(([id, reason]) => (reason === undefined ? [] : [id])).join(" ")}\n`);
  }
}

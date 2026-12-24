// The parity of `Scale`: the records of the router screen of the head are the records of the base (`scripts/scale-screen.ts`).
// The verdict is for each router. A route that changes with no statement fails the gate.
//
// - The A/A arm is the base a second time. A router that differs between the two is not deterministic, so its parity has no read, and the gate fails.
// - The head can have more fields than the base, for example a new measure. Such a field is not a change of a route.
// - The head can have more records than the base, for example of a new router. The summary gives their count.
// - A pull request that changes a route on purpose states it in `scripts/data/scale/moved.json`, with the digest of the new records of the router.
//   The digest holds for one output only, so a later change of the same router fails again.
//
// This module imports no package, except a type, and reads no file.
import { createHash } from "node:crypto";
import type { GateRecordCase } from "@mark1russell7/rigor-bench";

/** The schema of the file of the stated changes. */
export const MOVED_SCHEMA = "scale-moved/1";

/** A record of the router screen. */
export interface ParityRecord {
  readonly step: string;
  readonly strategy: string;
  readonly input: string;
  readonly options?: unknown;
  readonly [field: string]: unknown;
}

/** The stated change of one router: the digest of its new records and the reason. */
export interface MovedRouter {
  readonly digest: string;
  readonly why: string;
}

/** The fields of a record that hold a time, a computer or a commit. The parity does not read them. */
export const TIME_FIELDS: ReadonlySet<string> = new Set(["ms", "msRuns", "env", "commit"]);

/** This function gives the key of a record: the step, the router, its options and the input. */
export const keyOf = (r: ParityRecord): string => `${r.step}|${r.strategy}|${JSON.stringify(r.options ?? {})}|${r.input}`;

const isObject = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null && !Array.isArray(v);

/** This function gives the path of the first value of `base` that `head` does not have, or `undefined`. A field that only `head` has gives no path. */
export function firstMove(base: unknown, head: unknown, path = ""): string | undefined {
  if (!isObject(base) || !isObject(head)) return JSON.stringify(base) === JSON.stringify(head) ? undefined : path;
  for (const [k, v] of Object.entries(base)) {
    if (path === "" && TIME_FIELDS.has(k)) continue;
    const at = path === "" ? k : `${path}.${k}`;
    if (!(k in head)) return at;
    const move = firstMove(v, head[k], at);
    if (move !== undefined) return move;
  }
  return undefined;
}

/** This function gives the digest of the records of one router, with no time fields. The order of the records does not change it. */
export function routerDigest(records: readonly ParityRecord[]): string {
  const bodies = records.map((r) => JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !TIME_FIELDS.has(k))))).sort();
  return createHash("sha256").update(bodies.join("\n")).digest("hex").slice(0, 16);
}

/** The outcome of one router: `same`, `stated` for a stated change, `moved`, or `no read` when the two runs of the base differ. */
export type ParityOutcome = "same" | "stated" | "moved" | "no read";

/** The parity of one router. */
export interface RouterParity {
  readonly router: string;
  readonly outcome: ParityOutcome;
  readonly records: number;
  readonly same: number;
  /** The first records that are not the same, with the path of the first value that differs. */
  readonly moves: readonly { readonly key: string; readonly path: string }[];
  /** The digest of the records of the head. */
  readonly digest: string;
}

/** The parity of a screen. */
export interface Parity {
  readonly records: number;
  readonly same: number;
  /** The count of the records that only the head has. */
  readonly added: number;
  readonly routers: readonly RouterParity[];
  readonly pass: boolean;
}

/** This function gives each record of `from` that `to` does not repeat, with the path of the first value that differs. */
function movesOf(from: readonly ParityRecord[], to: ReadonlyMap<string, ParityRecord>, both: boolean): { key: string; path: string }[] {
  return from.flatMap((r) => {
    const key = keyOf(r);
    const other = to.get(key);
    const path = other === undefined ? "the record is missing" : (firstMove(r, other) ?? (both ? firstMove(other, r) : undefined));
    return path === undefined ? [] : [{ key, path }];
  });
}

/**
 * This function gives the parity of the records of the first round of each arm.
 * FAIL-CLOSED: a base with no records does not pass. Without the A/A arm, the function does not examine the repeat of the base.
 */
export function parityOf(base: readonly ParityRecord[], head: readonly ParityRecord[], aa: readonly ParityRecord[] | undefined, moved: Readonly<Record<string, MovedRouter>> = {}): Parity {
  const byKey = (list: readonly ParityRecord[]): Map<string, ParityRecord> => new Map(list.map((r) => [keyOf(r), r]));
  const [heads, repeats] = [byKey(head), aa === undefined ? undefined : byKey(aa)];
  const routers = [...new Set(base.map((r) => r.strategy))].map((router): RouterParity => {
    const own = base.filter((r) => r.strategy === router);
    const digest = routerDigest(head.filter((r) => r.strategy === router));
    const noise = repeats === undefined ? [] : movesOf(own, repeats, true);
    const moves = movesOf(own, heads, false);
    const outcome = noise.length > 0 ? "no read" : moves.length === 0 ? "same" : moved[router]?.digest === digest ? "stated" : "moved";
    return { router, outcome, records: own.length, same: own.length - moves.length, moves: (noise.length > 0 ? noise : moves).slice(0, 3), digest };
  });
  const known = byKey(base);
  return {
    records: base.length,
    same: routers.reduce((s, r) => s + r.same, 0),
    added: head.filter((r) => !known.has(keyOf(r))).length,
    routers,
    pass: routers.length > 0 && routers.every((r) => r.outcome === "same" || r.outcome === "stated"),
  };
}

/** This function gives one case for each router, in the words of `gateLine`. */
export function parityReads(p: Parity): { readonly case: string; readonly outcome: "pass" | "beyond" | "no read" }[] {
  return p.routers.map((r) => ({ case: `the records of ${r.router}`, outcome: r.outcome === "no read" ? "no read" : r.outcome === "moved" ? "beyond" : "pass" }));
}

/** This function gives the reason of a parity that does not pass, or `undefined` for a pass. */
export function parityReason(p: Parity): string | undefined {
  if (p.pass) return undefined;
  if (p.routers.length === 0) return "The base has no records";
  const noise = p.routers.filter((r) => r.outcome === "no read").map((r) => r.router);
  const moved = p.routers.filter((r) => r.outcome === "moved").map((r) => `${r.router} (${r.records - r.same} of ${r.records} records, digest ${r.digest})`);
  return [
    ...(noise.length > 0 ? [`Two runs of the base differ for ${noise.join(", ")}`] : []),
    ...(moved.length > 0 ? [`The head gives other records for ${moved.join(", ")}. State a change on purpose in packages/core/scripts/data/scale/moved.json`] : []),
  ].join(". ");
}

/** This function gives the stated changes from the text of `moved.json`. A text with another schema, a digest that is not 16 hexadecimal digits or an empty reason throws. */
export function parseMoved(text: string): Record<string, MovedRouter> {
  const doc = JSON.parse(text) as { readonly schema?: unknown; readonly routers?: unknown };
  if (doc.schema !== MOVED_SCHEMA || !isObject(doc.routers)) throw new Error(`The file of the stated changes does not have the schema ${MOVED_SCHEMA}.`);
  return Object.fromEntries(
    Object.entries(doc.routers).map(([router, v]) => {
      const { digest, why } = (isObject(v) ? v : {}) as { digest?: unknown; why?: unknown };
      if (typeof digest !== "string" || !/^[0-9a-f]{16}$/.test(digest)) throw new Error(`The stated change of ${router} has no digest of 16 hexadecimal digits.`);
      if (typeof why !== "string" || why.trim() === "") throw new Error(`The stated change of ${router} has no reason in "why".`);
      return [router, { digest, why }];
    }),
  );
}

/** This function gives one case for each router of the parity. The value is the count of the records that moved. A stated change passes, so its case has no value. */
export function parityCases(p: Parity): GateRecordCase[] {
  return parityReads(p).map((read, i) => {
    const { outcome, records, same } = p.routers[i]!;
    return outcome === "same" || outcome === "moved" ? { ...read, value: records - same, limit: 0, unit: "records" } : read;
  });
}

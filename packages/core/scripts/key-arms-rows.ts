// The rows of the read of the key of the edges (`docs/research/KEY-ARMS.md`). The script `key-arms.ts` writes them, and its test reads them again.
import { screen, SCREEN_V3, SCREEN_V5, SCREEN_V5_KEYS } from "../src/bench/screen/index.ts";
import { baseWays, screenVerdicts, type BaseWays } from "./screen-verdict.ts";

/** The routers that read the key of an edge with their default options. */
export const KEY_ROUTERS = ["shared", "trunks"] as const;

/** The router of single routes. It does not read the key, so it is the base of each arm. */
export const KEY_ARMS_BASE = "corners";

/** The arms: the values of `edgeKey`, and `one`, where each edge has the same key. */
export const KEY_ARMS = [...SCREEN_V5_KEYS, "one"] as const;
export type KeyArm = (typeof KEY_ARMS)[number];

/** The verdict of a router on one guard measure, against the base. */
export interface KeyArmGuard {
  readonly guard: string;
  readonly label: string;
  /** The mean gain over the families. A positive value is a gain of the router. */
  readonly mean: number;
  readonly p: number;
  /** The families against the label. */
  readonly against: number;
  readonly of: number;
}

/** One router on one arm: its shared ways and its verdicts. */
export interface KeyArmRow {
  readonly arm: KeyArm;
  readonly router: string;
  readonly ways: BaseWays;
  readonly guards: readonly KeyArmGuard[];
}

/** This function gives the rows of an arm. The option `families` keeps only these families of `screen-v3`. */
export function keyArmRows(arm: KeyArm, families: readonly string[] = SCREEN_V3.families.map((f) => f.name)): KeyArmRow[] {
  const key = arm === "one" ? "none" : arm;
  const { records } = screen("router", [KEY_ARMS_BASE, ...KEY_ROUTERS], {
    set: SCREEN_V5,
    baseline: false,
    families: families.map((f) => `${f}.key-${key}`),
    ...(arm === "one" ? { options: Object.fromEntries(KEY_ROUTERS.map((r) => [r, { rule: "all" }])) } : {}),
  });
  const verdicts = screenVerdicts(records, KEY_ARMS_BASE, KEY_ROUTERS);
  return KEY_ROUTERS.map((router) => ({
    arm,
    router,
    ways: baseWays(records, router)!,
    guards: verdicts
      .filter((v) => v.strategy === router)
      .map((v) => ({ guard: v.guard, label: v.label, mean: v.stratified, p: v.p, against: v.breadth.against, of: v.breadth.of })),
  }));
}

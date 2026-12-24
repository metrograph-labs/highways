import { describe, expect, it } from "vitest";
import * as highways from "../index.ts";
import { gutterRoutes } from "../routers/gutter.ts";
import { checkOptions, checkSchema, clampOptions, GUTTER_SCHEMA, KEYED_STRATEGIES, listOptions, OPTION_RECORDS, optionDefaults, PICK_SCHEMA, routerStrategies, type AnyOption, type OptionHolder } from "./index.ts";

/** The holders of the package: each strategy with a key, and each option record. */
const HOLDERS: readonly OptionHolder<object>[] = [...Object.values(KEYED_STRATEGIES).flat(), ...OPTION_RECORDS];

/** The exported records of numbers that are not options of a caller, each with its reason. */
const NOT_OPTIONS: Readonly<Record<string, string>> = {
  FINGERPRINT_HASH: "The hash options of the published fingerprints. Another value gives hashes that no table holds. A host does not set them.",
  GAP_BOOTSTRAP: "The runs, the level and the seed of the interval of a published verdict. A host does not set them.",
};

const optionRecord = (name: string): OptionHolder<object> => OPTION_RECORDS.find((r) => r.name === name)!;

describe("the option records that no strategy holds", () => {
  it("give a finite range to each number field of each strategy and each record", () => {
    for (const h of HOLDERS) {
      for (const [key, d] of Object.entries((h.schema ?? {}) as Record<string, AnyOption>)) {
        if (d.type !== "number" && d.type !== "integer") continue;
        expect(Number.isFinite(d.min) && Number.isFinite(d.max) && d.min < d.max, `${h.name} ${key}`).toBe(true);
      }
    }
  });

  it("give a holder to each exported record of option values, so a new record without a range fails here", () => {
    const loose: string[] = [];
    for (const [name, value] of Object.entries(highways as Record<string, unknown>)) {
      if (typeof value !== "object" || value === null || Array.isArray(value) || "name" in value) continue;
      const fields = Object.entries(value);
      if (!fields.some(([, v]) => typeof v === "number")) continue;
      const held = HOLDERS.some((h) => fields.every(([key]) => key in (h.schema ?? {})));
      if (!held && !(name in NOT_OPTIONS)) loose.push(name);
    }
    expect(loose).toEqual([]);
  });

  it("pass the check of a schema, and list each default", () => {
    expect(OPTION_RECORDS.map((r) => r.name)).toEqual(["pick", "gutter", "lane-stretch"]);
    for (const r of OPTION_RECORDS) expect(checkSchema(r), r.name).toEqual([]);
    expect(listOptions(optionRecord("pick")).map((o) => [o.key, o.value])).toEqual([["routesAt", 22], ["itemAt", 120]]);
    expect(optionDefaults(optionRecord("gutter"))).toEqual({ bendCost: 16, laneGap: 5 });
  });

  it("clamp and report the values of a host as for a strategy", () => {
    expect(clampOptions(optionRecord("pick"), { routesAt: 0, itemAt: 1e9 } as object)).toEqual({ routesAt: PICK_SCHEMA.routesAt.min, itemAt: PICK_SCHEMA.itemAt.max });
    expect(clampOptions(optionRecord("gutter"), { bendCost: 1e9, laneGap: -1 } as object)).toEqual({ bendCost: GUTTER_SCHEMA.bendCost.max, laneGap: 0 });
    expect(checkOptions(optionRecord("pick"), { routesAt: 0, other: 1 } as object).map((i) => i.message)).toEqual([
      `The option "routesAt" is 0, out of the range 1 to 16384.`,
      `The record "pick" has no option "other".`,
    ]);
  });

  it("hold one declaration of bendCost for the frames and the gutter", () => {
    expect(routerStrategies.corners.schema!.bendCost).toEqual(GUTTER_SCHEMA.bendCost);
  });

  it("give the true defaults of gutterRoutes, with two lanes in one gap", () => {
    const node = (id: string, x: number, y: number) => ({ id, box: { x, y, w: 40, h: 20 } });
    const frame = { x: 0, y: 0, w: 200, h: 200 };
    const nodes = [node("a", 80, 60), node("b", 80, 120)];
    const edges = nodes.map((end, i) => ({ plug: { point: { x: 0, y: 20 + 8 * i }, normal: { x: -1, y: 0 } }, end, side: "east" as const }));
    const run = (options?: object) => gutterRoutes(frame, nodes, edges, options);
    expect(run(optionDefaults(optionRecord("gutter")))).toEqual(run());
    expect(run({ laneGap: 2 })).not.toEqual(run());
  });
});

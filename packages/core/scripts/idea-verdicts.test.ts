import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allStrategyIdeas, committedVerdicts, ideaTable, ideaVerdicts, NO_VERDICT, OPTION_ROWS, rowKey, RULES_URL, rulesNote, TABLE_END, TABLE_START, VERDICT_SETS, verdictFaults, verdictIndex, withTable } from "./idea-verdicts.ts";
import { loadIdeas, type Idea } from "./ideas.ts";
import type { QueueSnapshot } from "./queue.ts";

const snap = (set: string, strategy: string, labels: Readonly<Record<string, string>>, more: Partial<QueueSnapshot> = {}): QueueSnapshot => ({
  set,
  step: "router",
  run: 1,
  rows: Object.entries(labels).map(([guard, label]) => ({ strategy, guard, label, families: [], breadth: { against: 0 } })),
  ...more,
});

describe("the verdicts of the built ideas", () => {
  const map = [
    { step: "router", strategy: "a", ideas: ["RULE-901"], options: { mode: ["RULE-901", "RULE-902"] } },
    { step: "highway", strategy: "b", ideas: ["RULE-901"] },
  ];
  const index = verdictIndex([
    ...VERDICT_SETS.map((set) => snap(set, "a", { R1: "better", B1: "worse", R4: "no verdict", R5: "depends on the mix" })),
    snap("screen-v1", "a", { R1: "worse" }, { run: "local-1" }),
    snap("screen-v1", "a-mode", { R1: "no verdict" }),
  ]);

  it("takes the builder with the most sets, and the row of the setting for an idea of an option", () => {
    expect(ideaVerdicts(map, index, { "RULE-902": "router/a-mode" })).toEqual([
      { id: "RULE-901", builders: ["router/a", "highway/b"], row: "router/a", missing: [] },
      { id: "RULE-902", builders: ["router/a.mode"], row: "router/a-mode", missing: ["screen-v2", "screen-v3"] },
    ]);
    // A row by hand wins over the row of the own strategy, because it is there when that row does not tell about the idea.
    expect(ideaVerdicts(map, index, { "RULE-901": "router/a-mode" })[0]).toMatchObject({ row: "router/a-mode", missing: ["screen-v2", "screen-v3"] });
    // With no row of its own, an option gets no verdict from the default of its strategy.
    expect(ideaVerdicts(map, index, {})[1]).toEqual({ id: "RULE-902", builders: ["router/a.mode"], missing: [...VERDICT_SETS] });
  });

  it("names each missing set, and each reason that is not necessary", () => {
    const verdicts = ideaVerdicts(map, index, { "RULE-902": "router/a-mode" });
    expect(verdictFaults(verdicts, {})).toEqual(["RULE-902 (router/a.mode) has no verdict on screen-v2, screen-v3."]);
    expect(verdictFaults(verdicts, { "RULE-902": "x" })).toEqual([]);
    expect(verdictFaults(verdicts, { "RULE-901": "x", "RULE-902": "x", "RULE-903": "x" })).toEqual([
      "RULE-903 has a reason in NO_VERDICT, and no strategy builds it.",
      "RULE-901 has its verdicts. Remove it from NO_VERDICT.",
    ]);
  });

  it("keeps the labels of the first snapshot, so a local screen does not hide a verdict of CI", () => {
    expect(index.get("router/a")?.get("screen-v1")?.["R1"]).toBe("better");
  });

  it("gives a room operator the key of its step", () => {
    expect(rowKey({ step: "whole", guards: "room" }, "room-fill")).toBe("room/fill");
    expect(rowKey({ step: "whole" }, "room-fill")).toBe("whole/room-fill");
  });

  it("writes one row for each idea, also for an idea with no strategy", () => {
    const ideas = ["RULE-901", "RULE-902", "RULE-903"].map((id) => ({ id }) as Idea);
    const lines = ideaTable(ideas, ideaVerdicts(map, index, { "RULE-902": "router/a-mode" }), index).split("\n");
    const said = "better: R1. mix: R5. worse: B1";
    expect(lines.slice(2)).toEqual([
      `| [RULE-901](#rule-901) | \`router/a\`, \`highway/b\` | \`router/a\` | ${said} | ${said} | ${said} | none |`,
      "| [RULE-902](#rule-902) | `router/a.mode` | `router/a-mode` | no verdict | no screen | no screen | none |",
      "| [RULE-903](#rule-903) | [none](#the-ideas-with-no-strategy) | | | | | |",
    ]);
    const cells = lines.map((l) => l.split("|").length);
    expect(new Set(cells).size).toBe(1);
  });

  it("changes only the block between the marks, and stops when a mark is missing", () => {
    const note = `a\n${TABLE_START}\nold\n${TABLE_END}\nb`;
    expect(withTable(note, "new")).toBe(`a\n${TABLE_START}\n\nnew\n\n${TABLE_END}\nb`);
    expect(withTable(withTable(note, "new"), "new")).toBe(withTable(note, "new"));
    expect(() => withTable("a", "new")).toThrow("a mark is missing");
  });
});

describe("the committed verdicts of the rules", () => {
  const index = committedVerdicts();
  const verdicts = ideaVerdicts(allStrategyIdeas(), index);

  it("has the current table in RULES.md", () => {
    const old = readFileSync(RULES_URL, "utf8").replace(/\r\n/g, "\n");
    expect(old === rulesNote(old), "The table of RULES.md is old. Run `node scripts/idea-verdicts.ts` in packages/core.").toBe(true);
  });

  it("has a verdict on the three sets for each idea of the rules that a strategy builds, with no reason for a gap", () => {
    const rules = verdicts.filter((v) => v.id.startsWith("RULE-"));
    expect(rules.length).toBeGreaterThanOrEqual(27);
    expect(rules.filter((v) => v.missing.length > 0).map((v) => v.id)).toEqual([]);
    expect(Object.keys(NO_VERDICT).filter((id) => id.startsWith("RULE-"))).toEqual([]);
  });

  it("names a screened row for each option in OPTION_ROWS, and each reason points to an idea with numbers", () => {
    expect(Object.entries(OPTION_ROWS).filter(([id, row]) => !index.has(row) || !verdicts.some((v) => v.id === id && v.row === row))).toEqual([]);
    const ideas = new Map(loadIdeas().map((r) => [r.id, r]));
    const numbers = (id: string): number => ((ideas.get(id)?.["result"] as { records?: readonly string[] } | undefined)?.records ?? []).length;
    expect(Object.keys(NO_VERDICT).filter((id) => numbers(id) === 0)).toEqual([]);
  });
});

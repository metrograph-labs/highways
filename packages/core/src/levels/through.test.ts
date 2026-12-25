import { describe, expect, it } from "vitest";
import { levelCrossings } from "../bench/measures/level-crossings.ts";
import { highwaysRegistry } from "../families/index.ts";
import type { Level, LevelItem, LevelLink } from "../model.ts";
import { gapLanes } from "../room/lanes.ts";
import { sectionsRouter } from "../routers/sections.ts";
import { asRouter, levelStrategies, routerStrategies, type Strategy } from "../strategies/index.ts";
import { CATALOG_OPERATORS } from "../strategies/unscreened.ts";
import { markMoved } from "../through.ts";

/** The level strategies of the catalog. `simplify` with `safe: false` can move a link into a box and out of one. */
const CATALOG = CATALOG_OPERATORS.filter((s): s is Strategy<"levels"> => s.step === "levels");

/** This function gives the ids that the measure of the bench finds for each link. The measure does not read the field. */
const measured = (level: Level): (readonly string[] | undefined)[] => {
  const of = new Map(levelCrossings(level).crossed.map((c) => [c.link, [...c.items].sort()] as const));
  return level.links.map((l) => of.get(l));
};
const fields = (level: Level): (readonly string[] | undefined)[] => level.links.map((l) => l.through);

describe("the field through of a level link (LEVEL-THROUGH)", () => {
  it("names the items that the measure finds, on each family", () => {
    const registry = highwaysRegistry();
    let crossed = 0;
    for (const { name } of registry.families()) {
      const { graph } = registry.generate(name, 1);
      for (const throughCost of [0, 8]) {
        const levels = sectionsRouter({ name: "sections-tree", stretch: Infinity, throughCost }).route(graph).levels ?? [];
        for (const level of levels.slice(0, -1)) {
          expect(fields(level), `${name}, level ${level.depth}, throughCost ${throughCost}`).toEqual(measured(level));
          crossed += fields(level).filter((f) => f !== undefined).length;
        }
      }
    }
    expect(crossed).toBeGreaterThan(10);
  }, 60_000);

  it.each([...Object.values(levelStrategies), ...CATALOG] as Strategy<"levels">[])("stays right with the level strategy $name", (level) => {
    let crossed = 0;
    for (const family of ["packed-grid", "maze", "walled-level", "many-groups"]) {
      const { graph } = highwaysRegistry().generate(family, 2);
      const levels = asRouter(routerStrategies.sections as Strategy<"router">, { level }).route(graph).levels ?? [];
      expect(levels.length).toBeGreaterThan(0);
      for (const l of levels.slice(0, -1)) {
        expect(fields(l), `${family}, level ${l.depth}`).toEqual(measured(l));
        crossed += fields(l).filter((f) => f !== undefined).length;
      }
    }
    expect(crossed).toBeGreaterThan(0);
  });

  it.each(CATALOG.map((s): [string, Strategy<"levels">, object] => [s.name, s, s.name === "simplify" ? { safe: false } : {}]))("stays right when %s takes a link out of a box", (_, level, levelOptions) => {
    for (const family of ["maze", "spiral", "walled-level", "local-mesh"]) {
      const { graph } = highwaysRegistry().generate(family, 1);
      const levels = sectionsRouter({ name: "sections", level, levelOptions }).route(graph).levels ?? [];
      for (const l of levels.slice(0, -1)) expect(fields(l), `${family}, level ${l.depth}`).toEqual(measured(l));
    }
  });

  it("keeps the bytes of a level whose links are clean", () => {
    const { graph } = highwaysRegistry().generate("dense-groups", 1);
    const levels = sectionsRouter({ name: "sections-tree", stretch: Infinity }).route(graph).levels!;
    for (const level of levels) for (const l of level.links) expect(Object.keys(l).sort()).toEqual(["count", "points", "source", "target"]);
  });

  it.each(["packed-grid", "nested"])("names the boxes that the route of a link in the last level goes through, without the frames, on %s", (family) => {
    const { graph } = highwaysRegistry().generate(family, 1);
    const last = sectionsRouter({ name: "sections-tree", stretch: Infinity }).route(graph).levels!.at(-1)!;
    expect(fields(last)).toEqual(measured(last));
    expect(fields(last).some((f) => f !== undefined)).toBe(true);
  });

  it("stays right on a board with margins around its boxes", () => {
    const { graph } = highwaysRegistry().generate("maze", 2);
    const levels = sectionsRouter({ name: "sections-tree", stretch: Infinity }).route({ ...graph, nodes: graph.nodes.map((n) => ({ ...n, margin: 3 })) }).levels!;
    for (const level of levels) expect(fields(level), `level ${level.depth}`).toEqual(measured(level));
  });
});

describe("a step that moves the links of a level", () => {
  const items: LevelItem[] = [
    { id: "a", box: { x: 0, y: 0, w: 20, h: 20 }, nodes: ["a"] },
    { id: "b", box: { x: 200, y: 0, w: 20, h: 20 }, nodes: ["b"] },
    { id: "w", box: { x: 100, y: -20, w: 20, h: 60 }, nodes: ["w"] },
  ];
  const through: LevelLink = { source: "a", target: "b", count: 1, points: [{ x: 20, y: 10 }, { x: 200, y: 10 }], through: ["w"] };
  const around: LevelLink = { source: "a", target: "b", count: 1, points: [{ x: 10, y: 20 }, { x: 10, y: 60 }, { x: 210, y: 60 }, { x: 210, y: 20 }] };

  it("loses the field when the new way is clean, and gets it when the new way goes through an item", () => {
    expect(markMoved(items, [through], [{ ...around, through: ["w"] }])).toEqual([around]);
    expect(markMoved(items, [around], [{ ...through, through: undefined! }])).toEqual([through]);
  });

  it("keeps the object of a link that does not move", () => {
    expect(markMoved(items, [through], [through])[0]).toBe(through);
  });

  it("keeps the field right after the lanes of the gaps", () => {
    const [link] = gapLanes(items, [through]);
    expect(link!.through).toEqual(["w"]);
  });
});

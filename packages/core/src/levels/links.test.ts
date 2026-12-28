import { describe, expect, it } from "vitest";
import type { Level, LevelItem, LevelLink } from "../model.ts";
import { moveLinks } from "./links.ts";

const item = (id: string, x: number, y: number): LevelItem => ({ id, box: { x, y, w: 20, h: 20 }, nodes: [id] }) as LevelItem;
const items = [item("a", 0, 0), item("b", 200, 0), item("c", 100, 60)];
const link = (source: string, target: string, y: number): LevelLink => ({ source, target, count: 1, points: [{ x: 20, y }, { x: 200, y }] });
const level = (links: LevelLink[]): Level => ({ depth: 0, items, links });
const last: Level = { depth: 1, items, links: [link("a", "b", 10)] };

describe("moveLinks", () => {
  const over = [{ x: 20, y: 10 }, { x: 110, y: 40 }, { x: 200, y: 10 }];
  const through = [{ x: 20, y: 10 }, { x: 110, y: 70 }, { x: 200, y: 10 }];

  it("gives a link its new way, and keeps the last level", () => {
    const [first, end] = moveLinks([level([link("a", "b", 10)]), last], ({ routes }) => routes.map((r) => ({ ...r, points: over })));
    expect(first!.links[0]!.points).toEqual(over);
    expect(end).toBe(last);
  });

  it("keeps the own way of a link that goes through one more item", () => {
    const levels = [level([link("a", "b", 10)]), last];
    expect(moveLinks(levels, ({ routes }) => routes.map((r) => ({ ...r, points: through })))).toEqual(levels);
  });

  it("keeps the links that the function does not give", () => {
    const levels = [level([link("a", "b", 10)]), last];
    expect(moveLinks(levels, () => [])).toEqual(levels);
  });

  it("gives the links in the order of their items, for each order of the links", () => {
    const seen: string[][] = [];
    const read = (links: LevelLink[]): void => {
      moveLinks([level(links), last], ({ graph }) => {
        seen.push(graph.edges.map((e) => `${e.source.node}${e.target.node}`));
        return [];
      });
    };
    const links = [link("b", "a", 12), link("a", "c", 8), link("a", "b", 10)];
    read(links);
    read([...links].reverse());
    expect(seen).toEqual([["ab", "ac", "ba"], ["ab", "ac", "ba"]]);
  });
});

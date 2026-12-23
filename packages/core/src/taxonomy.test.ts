import { readFileSync } from "node:fs";
import { checkInput } from "@mark1russell7/layout-contract";
import { describe, expect, it } from "vitest";
import { checkProperties, type Violation } from "./bench/properties.ts";
import { graphInput, type LayoutCell } from "./bench/screen/forms.ts";
import { cornersRouter, ROUTERS as BUILT_IN, type Graph, type Node, type Port, type Result } from "./index.ts";

const doc = readFileSync(new URL("../../../docs/research/TAXONOMY.md", import.meta.url), "utf8");
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

/** The part of the note under a heading, up to the next heading of the same level or a higher one. */
function section(title: string): string {
  const lines = doc.split("\n");
  const start = lines.findIndex((l) => /^#+ /.test(l) && l.replace(/^#+ /, "") === title);
  if (start < 0) throw new Error(`The note has no section "${title}".`);
  const depth = /^#+/.exec(lines[start]!)![0].length;
  const end = lines.findIndex((l, i) => i > start && /^#+ /.test(l) && /^#+/.exec(l)![0].length <= depth);
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n");
}

/** The cells of each table row of a text, without the head and the line below it. */
function rows(text: string): string[][] {
  const lines = text.split("\n");
  return lines
    .filter((l, i) => l.startsWith("| ") && !lines[i + 1]?.startsWith("|---"))
    .map((l) => l.slice(1, -1).split("|").map((c) => c.trim()));
}

const code = (cell: string): string[] => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

/** The exported types of a source text, with the names of their direct members. */
function typesOf(source: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const m of source.matchAll(/^export interface (\w+)[^{\n]*\{\n([\s\S]*?)^\}/gm))
    out.set(m[1]!, [...m[2]!.matchAll(/^ {2}(?:readonly )?(\w+)\??[:(]/gm)].map((f) => f[1]!));
  for (const m of source.matchAll(/^export type (\w+)\b/gm)) out.set(m[1]!, []);
  return out;
}

const a: Node = { id: "a", box: { x: 0, y: 0, w: 40, h: 20 } };
const b: Node = { id: "b", box: { x: 200, y: 0, w: 40, h: 20 } };
const board = (nodes: readonly Node[], source: Graph["edges"][number]["source"] = { node: "a" }, target = "b"): Graph => ({
  nodes,
  edges: [{ id: "1", source, target: { node: target } }],
});
const withPorts = (...ports: Port[]): Graph => board([{ ...a, ports }, b], { node: "a", port: "p" });

const finite = (r: Result): boolean => r.routes.every((route) => route.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
const rulesOf = (v: readonly Violation[]): string[] => v.map((x) => x.rule);

/** The proof that a router accepts a bad board: what its result shows. */
type Accepted = (graph: Graph, result: Result) => void;

/** One board for each input rule. The board breaks that rule and no other rule. */
const BAD: Record<string, { readonly graph: Graph; readonly accepted?: Accepted }> = {
  IN1: { graph: board([{ ...a, parent: "none" }, b]) },
  IN2: { graph: board([{ ...a, parent: "b" }, { ...b, parent: "a" }]) },
  IN3: { graph: withPorts({ id: "p", side: "east", along: 2 }) },
  IN4: { graph: withPorts({ id: "p", side: "east", range: [0.8, 0.2] }) },
  IN5: { graph: withPorts({ id: "p", side: "east", rowHeight: -1 }) },
  IN6: {
    graph: board([a, b], { node: "a" }, "none"),
    accepted: (g, r) => {
      expect(r.routes).toEqual([]);
      // Only the counts of the zoom levels show the fault. A router without levels shows nothing.
      expect([...new Set(rulesOf(checkProperties(g, r)))]).toEqual(r.levels ? ["counts-sum"] : []);
    },
  },
  IN7: {
    graph: board([a, b], { node: "a", port: "none" }),
    accepted: (g, r) => {
      expect(r.routes).toHaveLength(1);
      expect(checkProperties(g, r)).toEqual([]);
    },
  },
  IN8: {
    graph: board([a, b, { ...a, box: { ...a.box, y: 300 } }]),
    accepted: (_, r) => {
      expect(r.routes[0]!.points[0]!.y).toBeGreaterThanOrEqual(300);
    },
  },
  IN9: {
    graph: { nodes: [a, b], edges: [...board([]).edges, { id: "1", source: { node: "b" }, target: { node: "a" } }] },
    accepted: (g, r) => {
      expect(r.routes.map((x) => x.edge)).toEqual(["1", "1"]);
      expect(rulesOf(checkProperties(g, r))).toContain("ends-at-plugs");
    },
  },
  IN10: {
    graph: withPorts({ id: "p", at: { x: 0, y: 10 } }, { id: "p", at: { x: 40, y: 10 } }),
    accepted: (_, r) => {
      expect([0, 40]).toContain(r.routes[0]!.points[0]!.x);
    },
  },
  IN11: {
    graph: board([a, { ...b, box: { ...b.box, x: Number.NaN } }]),
    accepted: (_, r) => {
      const end = r.routes[0]!.points.at(-1)!;
      expect(!finite(r) || end.x < 200).toBe(true);
    },
  },
  IN12: {
    graph: board([a, { ...b, box: { ...b.box, w: -40 } }]),
    accepted: (_, r) => {
      expect(r.routes).toHaveLength(1);
      expect(finite(r)).toBe(true);
    },
  },
  IN13: {
    graph: withPorts({ id: "p", at: { x: 500, y: 500 } }),
    accepted: (g, r) => {
      expect(rulesOf(checkProperties(g, r))).toContain("ends-at-plugs");
    },
  },
  IN14: {
    graph: board([{ ...a, parent: "f" }, b, { id: "f", box: { x: 500, y: 500, w: 100, h: 100 } }]),
    accepted: (g, r) => {
      expect(r.routes).toHaveLength(1);
      expect(checkProperties(g, r)).toEqual([]);
    },
  },
  IN15: { graph: board([{ ...a, margin: -1 }, b]) },
};

const ROUTERS = BUILT_IN.filter((r) => ["corners", "shared", "sections"].includes(r.name));

/** The names of the routers after "only in" in a cell of the column "Held by". A cell without these words gives no name. */
const onlyIn = (heldBy: string): string[] => code(heldBy.split("only in")[1] ?? "");

/** This function tells if a router examines the rule with this cell "Held by". */
const holds = (heldBy: string, router: string): boolean => heldBy !== "nothing" && (onlyIn(heldBy).length === 0 || onlyIn(heldBy).includes(router));

describe("the note of the types", () => {
  const listed = new Map(rows(section("The types")).map((r) => [code(r[0]!)[0]!, code(r[1]!)]));
  const model = typesOf(read("./model.ts"));

  it("has a row for each type of the model, with each of its fields", () => {
    expect([...listed.keys()].sort()).toEqual([...model.keys()].sort());
    for (const [name, fields] of model) expect(listed.get(name), name).toEqual(fields);
  });

  it("counts the types and the input rules in its summary", () => {
    const size = (title: string): number => rows(section(title)).length;
    const groups = ["The board", "The ports", "The output", "The machinery"].map(size);
    const [board4, ports, output, machinery] = groups;
    expect(section("Summary")).toContain(
      `The model has ${model.size} types: ${board4} for the board, ${ports} for the ports, ${output} for the output and ${machinery} for the machinery.`,
    );
    const rules = rows(section("The rules of the input"));
    const open = rules.filter((r) => r[2] === "nothing").length;
    const partly = rules.filter((r) => onlyIn(r[2]!).length > 0);
    expect(section("Summary")).toContain(`${rules.length} rules hold for the input. The routers examine ${rules.length - open - partly.length} of them`);
    expect(partly.map((r) => r[0])).toEqual(["IN14"]);
    for (const [id, , heldBy] of partly) expect(section("Summary")).toContain(`Only \`${onlyIn(heldBy!).join("`, `")}\` examines ${id}`);
    expect(section("Summary")).toContain(`do not examine the other ${open} rules`);
    expect(section("Summary")).toContain(`${size("The gaps")} facts of the input have no dimension`);
  });

  it("has each rule of the check of the output", () => {
    const source = /readonly rule:([\s\S]*?);/.exec(read("./bench/properties.ts"))![1]!;
    const names = [...source.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
    expect(section("Summary")).toContain(`\`checkProperties\` examines ${names.length} rules of the output.`);
    expect(rows(section("The rules of the output")).map((r) => code(r[0]!)[0]!).sort()).toEqual(names.sort());
  });

  it("has each dimension of the cell", () => {
    // The record makes the type check fail for a new dimension of the cell.
    const cell: Record<keyof LayoutCell, true> = {
      containerSize: true,
      containerShape: true,
      obstacles: true,
      sizes: true,
      count: true,
      mode: true,
      edgeDensity: true,
      edgeShape: true,
      groups: true,
      ports: true,
      edgeKey: true,
      itemShape: true,
    };
    expect(rows(section("The dimensions of the input space")).map((r) => code(r[0]!)[0]!)).toEqual(Object.keys(cell));
  });
});

describe("the rules of the input", () => {
  const rules = rows(section("The rules of the input"));

  it("has a board for each rule of the note, and three routers", () => {
    expect(ROUTERS).toHaveLength(3);
    expect(rules.map((r) => r[0])).toEqual(Object.keys(BAD));
  });

  for (const [id, , heldBy] of rules)
    for (const router of ROUTERS)
      it(`${id}: ${router.name} ${holds(heldBy!, router.name) ? "throws a RangeError" : "gives no error"}`, () => {
        const { graph, accepted } = BAD[id!]!;
        if (holds(heldBy!, router.name)) {
          expect(() => router.route(graph)).toThrow(RangeError);
          return;
        }
        accepted!(graph, router.route(graph));
      });

  it("IN14: corners throws only when it routes in the frame, and the option outside turns the error off", () => {
    const { graph } = BAD["IN14"]!;
    const [child, other, frame] = graph.nodes as [Node, Node, Node];
    const corners = ROUTERS.find((r) => r.name === "corners")!;
    const good = (router: typeof corners, g: Graph): void => {
      const r = router.route(g);
      expect(r.routes).toHaveLength(1);
      expect(checkProperties(g, r)).toEqual([]);
    };
    expect(() => corners.route(graph)).toThrow(/"a" is not inside the box of its frame "f"/);
    // A frame that holds the box of its child is a valid input.
    good(corners, { ...graph, nodes: [child, other, { ...frame, box: { x: -20, y: -20, w: 100, h: 60 } }] });
    // The board still breaks the rule, but no end of its edge is in the frame.
    good(corners, { nodes: [...graph.nodes, { id: "c", box: { x: 200, y: 90, w: 40, h: 20 } }], edges: [{ id: "1", source: { node: "b" }, target: { node: "c" } }] });
    for (const outside of ["skip", "clamp"] as const) good(cornersRouter({ name: "corners", outside }), graph);
  });

  it("names only rules that the check of the input file reports", () => {
    // A newer version of the contract can report more rules. The note stays true then, so only the listed rules count.
    const listed = [.../reports the rules ([^.]*)\./.exec(section("The check of the input file"))![1]!.matchAll(/IN\d+/g)].map((m) => m[0]);
    expect(listed.length).toBeGreaterThan(0);
    for (const id of listed) {
      const input = graphInput(BAD[id]!.graph, { id: `test/${id}/s1`, set: "test", family: id, seed: 1 });
      expect(checkInput(input), id).not.toEqual([]);
    }
  });

  it("lets the good boards pass: an empty board, a loop, two equal edges, an overlap and a box with no area", () => {
    const good: Graph[] = [
      { nodes: [], edges: [] },
      board([a, b], { node: "a" }, "a"),
      { nodes: [a, b], edges: [...board([]).edges, { ...board([]).edges[0]!, id: "2" }] },
      board([a, { ...b, box: { ...b.box, x: 20, y: 10 } }]),
      board([a, { ...b, box: { ...b.box, w: 0, h: 0 } }]),
    ];
    for (const router of ROUTERS)
      for (const g of good) {
        const r = router.route(g);
        expect(r.routes).toHaveLength(g.edges.length);
        expect(checkProperties(g, r)).toEqual([]);
      }
  });
});

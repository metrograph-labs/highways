// The record of the study of the hub test (`docs/research/HUB-TEST.md`). A change of a route of `sections` or of a family fails here until the record is written again.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HUB_BOARDS, HUB_ROUTERS, hubRow, type HubRow } from "./hub-test-rows.ts";

const FILE = new URL("../../../docs/research/hub-test/record.json", import.meta.url);

describe("the record hub-test/1", () => {
  const record = JSON.parse(readFileSync(FILE, "utf8")) as { schema: string; rows: HubRow[] };

  it("has a row for each board and each router", () => {
    expect(record.schema).toBe("hub-test/1");
    expect(record.rows.map((r) => `${r.board} ${r.router}`)).toEqual(HUB_BOARDS.flatMap((b) => Object.keys(HUB_ROUTERS).map((r) => `${b} ${r}`)));
  });

  const boards = ["maze-largest/59", "comb/0", "many-groups/0"];
  it.each(boards.flatMap((board) => Object.keys(HUB_ROUTERS).map((router) => [board, router])))("holds the row of the current code for the board %s and the router %s", (board, router) => {
    const row = record.rows.find((r) => r.board === board && r.router === router)!;
    const now = hubRow(row.board, row.router);
    const counts = (r: HubRow) => [r.edges, r.directTooLong, r.directBack, ...[r.line, r.direct].flatMap((a) => [a.hubRoutes, a.ways, a.onWays, a.crossings, a.through])];
    expect(counts(now)).toEqual(counts(row));
    expect(now.direct.ink / row.direct.ink).toBeCloseTo(1, 9);
  });
});

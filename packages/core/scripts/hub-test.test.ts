// The record of the study of the hub test (`docs/research/HUB-TEST.md`). A change of a route of `sections` or of a family fails here until the record is written again.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HUB_BOARDS, HUB_ROUTERS, hubRow, type HubRow } from "./hub-test-rows.ts";

const FILE = new URL("../../../docs/research/hub-test/record.json", import.meta.url);

describe("the record hub-test/1", () => {
  it("holds the rows of the current code", () => {
    const record = JSON.parse(readFileSync(FILE, "utf8")) as { schema: string; rows: HubRow[] };
    expect(record.schema).toBe("hub-test/1");
    const routers = Object.keys(HUB_ROUTERS);
    expect(record.rows.map((r) => `${r.board} ${r.router}`)).toEqual(HUB_BOARDS.flatMap((b) => routers.map((r) => `${b} ${r}`)));
    for (const board of ["maze-largest/59", "comb/0", "many-groups/0"]) {
      for (const row of record.rows.filter((r) => r.board === board)) {
        const now = hubRow(board, row.router);
        const counts = (r: HubRow) => [r.edges, r.directTooLong, r.directBack, ...[r.line, r.direct].flatMap((a) => [a.hubRoutes, a.ways, a.onWays, a.crossings, a.through])];
        expect(counts(now), `${board} ${row.router}`).toEqual(counts(row));
        expect(now.direct.ink / row.direct.ink).toBeCloseTo(1, 9);
      }
    }
  });
});

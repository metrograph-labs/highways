import { readFileSync } from "node:fs";
import { cronLines } from "@mark1russell7/site-pages";
import { describe, expect, it } from "vitest";
import { READ_WORKFLOW, VERDICT_AGE_DAYS } from "./stamps.ts";

const root = new URL("../../../", import.meta.url);

/** This function gives the largest gap in days between the reads of a cron line with a list of days of the week. */
function largestGap(cron: string): number {
  const days = cron.split(" ")[4]!.split(",").map(Number).sort((a, b) => a - b);
  return Math.max(...days.map((day, i) => (days[i + 1] ?? days[0]! + 7) - day));
}

describe("the scheduled read of the verdicts", () => {
  it("holds the age limit when GitHub skips one read, with one day for the late start and the time of the read", () => {
    const crons = cronLines(readFileSync(new URL(READ_WORKFLOW, root), "utf8")).map((line) => line.cron);
    expect(crons).toHaveLength(1);
    expect(2 * largestGap(crons[0]!) + 1).toBeLessThan(VERDICT_AGE_DAYS);
  });

  it("lands on main: the job land of Screen starts after the stamps", () => {
    const text = readFileSync(new URL(".github/workflows/screen.yml", root), "utf8");
    const job = /^ {2}land:\n((?: {4}.*\n|\n)*)/m.exec(text)?.[1] ?? "";
    expect(job).toContain("needs: stamps");
    expect(job).toContain("needs.stamps.result == 'success'");
    expect(job).toContain("scripts/verdict-land.ts");
    expect(job).toContain("gh workflow run pages.yml");
  });
});

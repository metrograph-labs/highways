/**
 * This script makes the record `select/1` and its tables. The module `select-rows.ts` tells what the study asks.
 * - `node packages/core/scripts/select.ts route <i>/<n> <out.jsonl>` routes the part `i` of `n` of the boards.
 * - `node packages/core/scripts/select.ts join <part.jsonl> ...` writes the record from its parts.
 * - `node packages/core/scripts/select.ts report` writes the tables to `docs/research/select/report.json` and prints them as Markdown.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { readTimes } from "./portfolio-sets.ts";
import { ARMS, CAP, FEATURES, HYPOTHESES, POOL, sameFamilyShare, SCHEMA, selectBoard, selectInputs, selectRows, testHypothesis, type HypothesisResult, type SelectBoard, type SelectRecord, type SelectRow } from "./select-rows.ts";

/** The path of the record. */
export const RECORD_PATH = fileURLToPath(new URL("./data/select/record.json.gz", import.meta.url));
/** The path of the tables. */
export const REPORT_PATH = fileURLToPath(new URL("../../../docs/research/select/report.json", import.meta.url));

/** This function reads the record. */
export const loadSelectRecord = (path: string = RECORD_PATH): SelectRecord => JSON.parse(gunzipSync(readFileSync(path)).toString("utf8")) as SelectRecord;

/** The tables of the study. */
export interface SelectReport {
  readonly schema: string;
  readonly boards: number;
  readonly sameFamilyShare: number;
  readonly rows: readonly SelectRow[];
  readonly hypotheses: readonly HypothesisResult[];
}

/** This function gives the tables of a record. */
export function selectReport(record: SelectRecord): SelectReport {
  return {
    schema: "select-report/1",
    boards: record.boards.length,
    sameFamilyShare: sameFamilyShare(record.boards),
    rows: selectRows(record, readTimes()),
    hypotheses: HYPOTHESES.map((h) => testHypothesis(record.boards, h)),
  };
}

const f3 = (v: number): string => v.toFixed(3);
const pct = (v: number): string => `${Math.round(v * 100)}%`;

/** This function gives the tables as Markdown. */
export function reportMarkdown(report: SelectReport): string {
  const lines = [
    `| split | rule | limit | boards | ${ARMS.map((a) => `\`${a}\``).join(" | ")} | \`near\` - \`band\` | interval | families for / against | p | \`flat\` - \`band\` | interval | families for / against | p |`,
    `|---|---|---|---:|${ARMS.map(() => "---:").join("|")}|---:|---|---:|---:|---:|---|---:|---:|`,
    ...report.rows.map((r) => {
      const limit = "k" in r.limit ? `${r.limit.k} member${r.limit.k === 1 ? "" : "s"}` : `${r.limit.budgetMs} ms`;
      const cells = [r.difference, r.flatDifference].map((d) => `${f3(d.mean)} | ${f3(d.low)} to ${f3(d.high)} | ${d.families[0]} / ${d.families[1]} | ${f3(d.p)}`).join(" | ");
      return `| ${r.split} | \`${r.rule}\` | ${limit} | ${r.boards} | ${ARMS.map((a) => f3(r.mean[a])).join(" | ")} | ${cells} |`;
    }),
    "",
    "| hypothesis: the arm beats `shared` | side | threshold | held-out: rule / constant | unseen: rule / constant | holds |",
    "|---|---|---:|---:|---:|---|",
    ...report.hypotheses.map(
      (h) =>
        `| \`${h.arm}\` on ${h.measure} | ${h.side} \`${h.feature}\` | ${h.threshold} | ${pct(h.heldOut.hit)} / ${pct(h.heldOut.constant)} (${h.heldOut.boards}) | ${pct(h.unseen.hit)} / ${pct(h.unseen.constant)} (${h.unseen.boards}) | ${h.holds ? "yes" : "no"} |`,
    ),
  ];
  return `${lines.join("\n")}\n`;
}

if (import.meta.main) {
  const [command, ...args] = process.argv.slice(2);
  if (command === "route") {
    const [i, n] = (args[0] ?? "0/1").split("/").map(Number) as [number, number];
    const out = args[1]!;
    writeFileSync(out, "");
    for (const input of selectInputs().filter((_, at) => at % n === i)) {
      const t = performance.now();
      appendFileSync(out, `${JSON.stringify(selectBoard(input))}\n`);
      console.log(`${input.id} ${Math.round(performance.now() - t)} ms`);
    }
  } else if (command === "join") {
    const byId = new Map(args.flatMap((path) => readFileSync(path, "utf8").split("\n").filter(Boolean)).map((line) => JSON.parse(line) as SelectBoard).map((b) => [b.id, b]));
    const boards = selectInputs().map((input) => {
      const board = byId.get(input.id);
      if (board === undefined) throw new Error(`The parts have no board "${input.id}".`);
      return board;
    });
    const record: SelectRecord = { schema: SCHEMA, cap: CAP, pool: POOL, features: FEATURES, boards };
    mkdirSync(dirname(RECORD_PATH), { recursive: true });
    writeFileSync(RECORD_PATH, gzipSync(JSON.stringify(record), { level: 9 }));
    console.log(`Wrote ${boards.length} boards.`);
  } else if (command === "report") {
    const report = selectReport(loadSelectRecord());
    mkdirSync(dirname(REPORT_PATH), { recursive: true });
    writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 1)}\n`);
    process.stdout.write(reportMarkdown(report));
  } else {
    throw new Error("Usage: node packages/core/scripts/select.ts route <i>/<n> <out.jsonl> | join <part.jsonl> ... | report");
  }
}

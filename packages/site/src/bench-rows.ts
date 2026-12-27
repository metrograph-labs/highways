// The reader of the two files of a benchmark record. The pages take the types of a row from this reader, so a page reads only a field that the reader examines.
// The job `land` of `Bench` and the Pages build use the same reader. Thus a record with a bad field does not get to a page.
import { decodeArray, decodeBoolean, decodeFields, decodeNumber, decodeOptional, decoderOf, decodeText, readNumber, readText, readTime, type Decoded, type Decoder } from "@mark1russell7/optional/read";
import { jsonReader, readServedSet, servedSetLines, type DataReader } from "@mark1russell7/site-pages/served-data";

/** The names of the two files of a record. */
export const BENCH_FILES = ["bench.json", "bench-meta.json"] as const;

const decodeRow = decodeFields({
  router: decodeText,
  fixture: decodeText,
  nodes: decodeNumber,
  edges: decodeNumber,
  ms: decodeNumber,
  violations: decodeNumber,
  quality: decodeFields({ ink: decodeNumber, crossings: decodeNumber, crossingsEstimated: decodeBoolean, bends: decodeNumber, detour: decodeNumber }),
  /** Only a cell with a baseline router has the paired time. */
  paired: decodeOptional(decodeFields({ ratio: decodeNumber })),
});

/** The fields of a row that the pages read. A new field on a page needs its reader here first, or the type check fails. */
export type PageBenchRow = Decoded<typeof decodeRow>;

const decodeRows = decodeArray(decodeRow);

/** This decoder gives the rows of `bench.json`. A record with no rows is a fault, because the page then has no table. */
export const decodeBenchRows: Decoder<readonly PageBenchRow[]> = (value) => {
  const rows = decodeRows(value);
  return rows.tag === "ok" && rows.value.length === 0 ? { tag: "err", error: { path: [], expected: "a list with rows", found: "array" } } : rows;
};

const textLike = (form: RegExp, expected: string): Decoder<string> => decoderOf((value) => (form.test(readText(value) ?? "") ? readText(value) : undefined), expected);

/** This decoder gives the fields of `bench-meta.json` that the pages, the overlay and the data gate read. */
export const decodeBenchMeta = decodeFields({
  run: decoderOf((value) => ((readNumber(value) ?? 0) > 0 ? readNumber(value) : undefined), "the id of a run"),
  sha: textLike(/^[0-9a-f]{40}$/, "a full commit"),
  date: textLike(/^\d{4}-\d{2}-\d{2}$/, "a day"),
  time: decoderOf((value) => (readTime(value) === undefined ? undefined : readText(value)), "a time with a zone"),
  core: textLike(/^\d+\.\d+\.\d+/, "a version of the engine"),
});

/** The reader of each file of a record, by the name of the file. */
export const BENCH_READERS: Readonly<Record<(typeof BENCH_FILES)[number], DataReader>> = {
  "bench.json": jsonReader(decodeBenchRows),
  "bench-meta.json": jsonReader(decodeBenchMeta),
};

/** This function gives the faults of the two files as lines, each with its file and its field. It gives `undefined` when the pages can read the record. */
export function recordFault(rowsText: string, metaText: string): string | undefined {
  const set = readServedSet(new Map([["bench.json", rowsText], ["bench-meta.json", metaText]]), BENCH_READERS);
  return set.faults.length === 0 ? undefined : servedSetLines(set).join("\n");
}

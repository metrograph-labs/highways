// This script makes the committed file of the subway map from the files that `subway-fetch.ts` reads.
// Start from the root: `node packages/site/scripts/subway-data.ts <folder>`. It writes `packages/site/src/subway/subway.json`.
// It sends no request. The same input files give the same bytes. The script stops before the write when a record is lost.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readZipEntries } from "@mark1russell7/files/archive";
import { parseCsv } from "@procedures/json/csv";
import { sha256Of } from "polite-crawler/pinned";
import { buildSubway, type SourceRow } from "../src/subway/build.ts";
import { checkSubway, type SubwayFile } from "../src/subway/file.ts";
import { SUBWAY_SOURCES, type FetchRecord, type SubwaySource } from "../src/subway/sources.ts";

const folder = process.argv[2];
if (folder === undefined) {
  console.error("Start: node packages/site/scripts/subway-data.ts <folder>");
  process.exit(2);
}
const fetched = JSON.parse(readFileSync(join(folder, "fetched.json"), "utf8")) as FetchRecord[];

/** This function reads one fetched file, and it stops when the bytes are not the bytes of the record. */
function bytesOf(id: SubwaySource["id"]): Uint8Array {
  const bytes = readFileSync(join(folder!, SUBWAY_SOURCES.find((s) => s.id === id)!.file));
  if (sha256Of(bytes) !== fetched.find((f) => f.id === id)?.sha256) throw new Error(`The file of "${id}" is not the file of its record.`);
  return bytes;
}
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const feed = readZipEntries(bytesOf("gtfs"));
if (!feed.ok) throw new Error(`The feed is not a ZIP archive that the reader accepts: ${JSON.stringify(feed.error)}`);
const table = (name: string): SourceRow[] => {
  const entry = feed.entries.find((e) => e.name === name);
  if (entry === undefined) throw new Error(`The feed has no file "${name}".`);
  return parseCsv(text(entry.bytes), { header: true });
};
const dataset = (id: SubwaySource["id"]): SourceRow[] => JSON.parse(text(bytesOf(id))) as SourceRow[];

const file = buildSubway(
  { routes: table("routes.txt"), trips: table("trips.txt"), shapes: table("shapes.txt"), stopTimes: table("stop_times.txt"), stations: dataset("stations"), complexes: dataset("complexes"), entrances: dataset("entrances") },
  SUBWAY_SOURCES,
  fetched,
);
const faults = checkSubway(file);
if (faults.length > 0) {
  console.error(faults.join("\n"));
  process.exit(1);
}

/** This function writes one record on each line, so a change of one record is a change of one line. */
function print(value: SubwayFile): string {
  const parts = Object.entries(value).map(([key, part]) => {
    const body = Array.isArray(part) ? `[\n${part.map((p) => JSON.stringify(p)).join(",\n")}\n]` : JSON.stringify(part);
    return `${JSON.stringify(key)}: ${body}`;
  });
  return `{\n${parts.join(",\n")}\n}\n`;
}
const path = join(import.meta.dirname, "../src/subway/subway.json");
writeFileSync(path, print(file));
console.log(`${file.counts.stations} stations, ${file.lines.length} lines, ${file.tracks.length} tracks, ${file.entrances.length} entrances.`);

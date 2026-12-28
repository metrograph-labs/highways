// This script fetches the open data files of the subway map, one time each.
// Start from the root: `node packages/site/scripts/subway-fetch.ts <folder>`. The folder is outside the repository.
// A file that is in the folder is not fetched again. Remove it for a new read. `subway-data.ts` then makes the committed file.
// `polite-crawler` sends each request: one request at a time to each host, with the backoff of the host and a span for each request.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fetchTransport, send } from "polite-crawler/api";
import { sha256Of } from "polite-crawler/pinned";
import { HostScheduler, realClock } from "polite-crawler/politeness";
import { SUBWAY_SOURCES, type FetchRecord } from "../src/subway/sources.ts";

const folder = process.argv[2];
if (folder === undefined) {
  console.error("Start: node packages/site/scripts/subway-fetch.ts <folder>");
  process.exit(2);
}
mkdirSync(folder, { recursive: true });
const recordPath = join(folder, "fetched.json");
let records: FetchRecord[] = existsSync(recordPath) ? (JSON.parse(readFileSync(recordPath, "utf8")) as FetchRecord[]) : [];
const pace = { scheduler: new HostScheduler(realClock, 1), now: realClock.now };
const transport = fetchTransport({ userAgent: "map-data-script/1.0", timeoutMs: 180_000, maxBytes: 200_000_000 });
for (const s of SUBWAY_SOURCES) {
  const path = join(folder, s.file);
  if (existsSync(path) && records.some((r) => r.id === s.id)) {
    console.log(`${s.id}: the folder has the file, so there is no request.`);
    continue;
  }
  const answer = await send(pace, transport, { source: "MTA open data", host: new URL(s.url).host, minIntervalMs: 2000, what: s.title, exchange: { method: "GET", url: s.url, headers: {}, body: null, read: "bytes" } });
  const bytes = answer.reply.bytes;
  if (answer.reply.status !== 200 || bytes === undefined) throw new Error(`${s.title}: the server gave the status ${answer.reply.status}.`);
  writeFileSync(path, bytes);
  const modified = answer.reply.headers["last-modified"];
  // A new read takes the place of the old record.
  records = [...records.filter((r) => r.id !== s.id), { id: s.id, url: s.url, at: new Date().toISOString(), modified: modified === undefined ? null : new Date(modified).toISOString(), bytes: bytes.length, sha256: sha256Of(bytes) }];
  writeFileSync(recordPath, `${JSON.stringify(records, null, 2)}\n`);
  console.log(`${s.id}: ${bytes.length} bytes.`);
}

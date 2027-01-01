/**
 * The file of a predicate dump (DENSE-DUMP). It has the full boards, and then the part of the board in work.
 * The three dumps of the dense board before request 500 hit their job limits, and each left an empty file (runs 41470089660, 46574703251 and 46730410439).
 * The job uploads the file that is on the disk. So a job that dies at any time leaves the last part, with `"stopped": true` in its total line.
 */
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { constants, gunzipSync, gzipSync } from "node:zlib";

/** One line of the dump. */
export type DumpLine = Record<string, unknown>;

/**
 * This function writes a file in one step, so a reader does not see half of it, also when the script dies.
 * The name of the temporary file starts with a dot, so the upload of the job does not take it.
 */
export function writeWhole(path: string, bytes: string | Buffer): void {
  const temp = join(dirname(path), `.${basename(path)}.tmp`);
  writeFileSync(temp, bytes);
  renameSync(temp, path);
}

/** This function gives the log line of a board from its total line. The word `stopped` or the errors go after the seconds. */
export function boardLine(total: DumpLine, seconds: number, errors: readonly string[] = []): string {
  return (
    `${String(total["case"])}: ${String(total["totalSegmentPairs"])} pairs (${String(total["nearSegmentPairs"])} near), ${String(total["totalBoxTests"])} box tests (${String(total["nearBoxTests"])} near), ` +
    `${String(total["lines"])} lines, ${seconds.toFixed(1)} s${errors.length > 0 ? `, errors: ${errors.join("; ")}` : ""}${total["stopped"] === true ? ", stopped" : ""}`
  );
}

/** This function gives the last whole line of a dump file, or `undefined` for a file with no line. A process that was stopped can leave half of a line or of a gzip member. */
export function lastLine(path: string): DumpLine | undefined {
  const bytes = readFileSync(path);
  if (bytes.length === 0) return undefined;
  const text = path.endsWith(".gz") ? gunzipSync(bytes, { finishFlush: constants.Z_SYNC_FLUSH }).toString("utf8") : bytes.toString("utf8");
  const line = text.slice(0, text.lastIndexOf("\n")).split("\n").at(-1);
  return line === undefined || line === "" ? undefined : (JSON.parse(line) as DumpLine);
}

/** The file of the lines. A name with `.gz` gets one gzip member for each board. The members give one stream of lines. */
export class DumpFile {
  readonly path: string;
  private readonly gz: boolean;
  /** The count of the bytes of the full boards. The part of the board in work starts after them. */
  private full = 0;
  private hasPart = false;

  /** This constructor makes the folder and an empty file. */
  constructor(path: string) {
    this.path = resolve(path);
    this.gz = path.endsWith(".gz");
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, "");
  }

  private bytes(lines: readonly DumpLine[]): Buffer {
    const text = lines.map((l) => JSON.stringify(l)).join("\n") + "\n";
    return this.gz ? gzipSync(text) : Buffer.from(text);
  }

  /** This function puts `bytes` after the full boards, in place of the part before it. */
  private replace(bytes: Buffer): void {
    writeWhole(this.path, Buffer.concat([readFileSync(this.path).subarray(0, this.full), bytes]));
  }

  /** This function writes the lines of the board in work. The next part, or the full board, replaces it. */
  part(lines: readonly DumpLine[]): void {
    this.replace(this.bytes(lines));
    this.hasPart = true;
  }

  /** This function writes the last lines of a board. */
  board(lines: readonly DumpLine[]): void {
    const bytes = this.bytes(lines);
    // Most boards have no part, and an append does not read the boards before it again.
    if (this.hasPart) this.replace(bytes);
    else appendFileSync(this.path, bytes);
    this.hasPart = false;
    this.full += bytes.length;
  }
}

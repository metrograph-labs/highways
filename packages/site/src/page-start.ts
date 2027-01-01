// The budget of a page start: what the first load of a built page holds, and its cost on three classes of device.
// The law comes from `pageStart` of `@mark1russell7/capacity`. This module reads text and gives data. It opens no file and no browser.
import { gzipSync } from "node:zlib";
import { pageStart, type PageDevice, type PageLoad } from "@mark1russell7/capacity";
import { moduleKeys, modulePreloads, pageModules, pageScripts, readGraph, styleSheets } from "@mark1russell7/site-pages/page-probes";

/** A class of device: its link, its CPU, its screen, and the limits of a page start on it. */
export interface DeviceClass {
  readonly name: string;
  /** The round trip and the speed of the link, as Chrome DevTools applies them to a page. */
  readonly rttMs: number;
  readonly bytesPerMs: number;
  /** The CPU slowdown against a desktop CPU, as the CPU throttling of Chrome DevTools. */
  readonly cpuSlowdown: number;
  readonly screen: { readonly width: number; readonly height: number; readonly scale: number };
  readonly limits: PageLimits;
  /** The source of the numbers of the link and of the CPU. */
  readonly source: string;
}

/** The limits of a page start: the bytes on the wire, the time of the network, and the longest task of the CPU. */
export interface PageLimits {
  readonly bytes: number;
  readonly startMs: number;
  readonly taskMs: number;
}

/** The time that a desktop CPU needs for 1 KiB of script, in milliseconds. It is an estimate: the long tasks of a measured start over the size of its scripts. */
export const DESKTOP_MS_PER_KIB = 0.25;

const KIB = 1024;

/**
 * The classes of device. The links are the presets of Chrome DevTools, with the factors that DevTools applies (`NetworkManager.ts` of `devtools-frontend`).
 * The limits are a decision for each public page. The shared package has the law, but it has no classes, so the classes are here.
 */
export const DEVICE_CLASSES: readonly DeviceClass[] = [
  {
    name: "phone",
    rttMs: 150 * 3.75,
    bytesPerMs: (1600 / 8) * 0.9,
    cpuSlowdown: 4,
    screen: { width: 390, height: 844, scale: 3 },
    limits: { bytes: 300 * KIB, startMs: 3000, taskMs: 1000 },
    source: "DevTools `Slow 4G`: 150 ms times 3.75, 1.6 Mbit/s times 0.9. CPU: `4x slowdown`.",
  },
  {
    name: "slow computer",
    rttMs: 400 * 5,
    bytesPerMs: (500 / 8) * 0.8,
    cpuSlowdown: 6,
    screen: { width: 360, height: 640, scale: 2 },
    limits: { bytes: 300 * KIB, startMs: 10_000, taskMs: 1500 },
    source: "DevTools `3G`, the slow preset: 400 ms times 5, 500 kbit/s times 0.8. CPU: `6x slowdown`.",
  },
  {
    name: "headset",
    rttMs: 60 * 2.75,
    bytesPerMs: (9000 / 8) * 0.9,
    cpuSlowdown: 4,
    screen: { width: 1280, height: 720, scale: 1 },
    limits: { bytes: 600 * KIB, startMs: 1500, taskMs: 1000 },
    source: "DevTools `Fast 4G`: 60 ms times 2.75, 9 Mbit/s times 0.9. CPU: `4x slowdown`.",
  },
];

/** A file of the first load. */
export interface PageFile {
  readonly name: string;
  readonly kind: "html" | "script" | "style";
  /** The bytes on the wire, with gzip. */
  readonly bytes: number;
  /** The bytes of the text, with no compression. */
  readonly textBytes: number;
  /** The HTML is on level 1. A file is on the level after the file that names it. */
  readonly level: number;
}

/**
 * This function gives the files of the first load of a built page. The list has the HTML, then each script and each style sheet that the start needs.
 * `@mark1russell7/site-pages` reads the tags of the page and the graph of its modules, so this gate has no parser of its own.
 * A module of `import()` loads later, so it is not in the list. A file of another origin is not in the list, because the build does not hold it.
 *
 * @param base - The path of the site, with a slash at its end, for example `/highways/`.
 * @param read - This function gives the text of a file of the build. It throws an error for a file that is not there.
 */
export async function firstLoad(page: string, base: string, read: (name: string) => string): Promise<PageFile[]> {
  const origin = "https://site.invalid";
  const at = `${origin}${base}${page}`;
  const nameOf = (address: string): string => {
    const { pathname } = new URL(address, origin);
    if (!pathname.startsWith(base)) throw new Error(`The page ${page} names ${pathname}, which is not under ${base}.`);
    return pathname.slice(base.length);
  };
  const fileOf = (name: string, kind: PageFile["kind"], text: string, level: number): PageFile => ({ name, kind, bytes: gzipSync(text).length, textBytes: Buffer.byteLength(text), level });

  const html = read(page);
  const { roots, resolve } = pageModules(html, at);
  // `pageModules` leaves out a classic script and a script with `async`. Their bytes are a part of the load too.
  const sources = pageScripts(html).flatMap((script) => (script.src === undefined ? [] : [new URL(script.src, at).href]));
  const named = [...sources, ...roots, ...modulePreloads(html, at)];
  const nodes = await readGraph(named, async (path) => ({ status: 200, text: read(nameOf(path)) }), { origin, resolve });

  // The keys come level by level, so the first file that names a module gives its level.
  const levels = new Map(named.map((address) => [address, 2]));
  const scripts = moduleKeys(named, nodes).map((address) => {
    const { answer, children } = nodes.get(address)!;
    const level = levels.get(address)!;
    for (const child of children) if (!levels.has(child)) levels.set(child, level + 1);
    return fileOf(nameOf(address), "script", answer.text, level);
  });
  const sheets = [...new Set(styleSheets(html, at).map((sheet) => sheet.address))].filter((address) => new URL(address).origin === origin).map(nameOf);
  return [fileOf(page, "html", html, 1), ...scripts, ...sheets.map((name) => fileOf(name, "style", read(name), 2))];
}

/** This function gives the load of a page for the law `pageStart`. */
export const loadOf = (files: readonly PageFile[]): PageLoad => ({
  bytes: files.reduce((n, f) => n + f.bytes, 0),
  files: files.length - 1,
  levels: Math.max(...files.map((f) => f.level)),
  textBytes: files.reduce((n, f) => n + f.textBytes, 0),
});

/** This function gives the device of a class for the law `pageStart`. GitHub Pages serves HTTP/2, so one connection carries each file. */
export const deviceOf = (c: DeviceClass): PageDevice => ({ rttMs: c.rttMs, bytesPerMs: c.bytesPerMs, connections: Infinity, textMsPerKib: DESKTOP_MS_PER_KIB * c.cpuSlowdown });

/** The three measures of a page start. */
export type PageMeasure = keyof PageLimits;

/** One measure of one page on one class of device, with its limit. */
export interface PageCheck {
  readonly page: string;
  readonly device: string;
  readonly measure: PageMeasure;
  readonly value: number;
  readonly limit: number;
  readonly ok: boolean;
}

/**
 * This function compares the first load of a page with the limits of each class.
 * It throws an error for a page with no script or no style sheet. Such a page is a fault of the read, not a light page.
 */
export function checkPage(page: string, files: readonly PageFile[], classes: readonly DeviceClass[] = DEVICE_CLASSES): PageCheck[] {
  for (const kind of ["script", "style"] as const) if (!files.some((f) => f.kind === kind)) throw new Error(`The first load of ${page} has no ${kind}, so the page has no read.`);
  const load = loadOf(files);
  return classes.flatMap((c) => {
    const cost = pageStart(load, deviceOf(c));
    const values: PageLimits = { bytes: load.bytes, startMs: cost.networkMs, taskMs: cost.cpuMs };
    return (["bytes", "startMs", "taskMs"] as const).map((measure) => ({ page, device: c.name, measure, value: values[measure], limit: c.limits[measure], ok: values[measure] <= c.limits[measure] }));
  });
}

/** The verdict of some timed runs: `inside`, `over`, or `no read` for runs that differ too much. Only `inside` is a pass. */
export type TimedVerdict = "inside" | "over" | "no read";

/** The count of the timed runs of one page on one class. */
export const TIMED_RUNS = 5;

/**
 * This function gives the verdict of the timed runs of one measure. The spread is the slowest run minus the fastest run.
 *
 * - `inside`: the slowest run plus the spread is not above the limit. So one more run that is as much slower is also inside.
 * - `over`: the fastest run is above the limit.
 * - `no read`: each other result, and each result with too few runs or with a value that is not a number.
 */
export function timedVerdict(runs: readonly number[], limit: number): TimedVerdict {
  if (runs.length < TIMED_RUNS || !runs.every((v) => Number.isFinite(v) && v >= 0)) return "no read";
  const low = Math.min(...runs);
  const high = Math.max(...runs);
  if (low > limit) return "over";
  return high + (high - low) <= limit ? "inside" : "no read";
}

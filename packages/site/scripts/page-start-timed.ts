// The time of a page start in a browser, on each class of device of `page-start.ts`: five cold starts for each page and class.
// Start: `node packages/site/scripts/page-start-timed.ts <out dir of the build> <page,page>`. The variable `SITE_BASE` is the path of the site, as in the build.
// The variable `PLAYWRIGHT_DIR` names the folder that holds `playwright-core`. The browser is the Chrome of the machine, or the channel of `BROWSER_CHANNEL`.
// The numbers of a shared computer are no evidence, so a verdict comes only from CI. Runs that differ too much give `no read`, and that is no pass.
import { existsSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { extname, join, resolve, sep } from "node:path";
import { gzipSync } from "node:zlib";
import { createPrinter } from "@mark1russell7/text/print";
import { callerOf } from "@procedures/client/browser";
import { DEVICE_CLASSES, TIMED_RUNS, type DeviceClass } from "../src/page-start.ts";
import { pageStartModule } from "../src/page-start-procedures.ts";

/** The time after the start of a page in which a long task still counts, in milliseconds. */
const SETTLE_MS = 3000;

const TYPES: Readonly<Record<string, string>> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };

/** One timed start: the end of the first scripts, and the longest task of the main thread. */
interface TimedRun {
  readonly startMs: number;
  readonly taskMs: number;
}

/** The part of `playwright-core` that this file calls. */
interface Session {
  send(method: string, params?: object): Promise<unknown>;
}
interface Tab {
  addInitScript(run: () => void): Promise<void>;
  route(url: (url: URL) => boolean, handle: (route: { abort(): Promise<void> }) => Promise<void>): Promise<void>;
  goto(url: string, options: { readonly waitUntil: "load"; readonly timeout: number }): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  evaluate<T>(read: () => T): Promise<T>;
}
interface Context {
  newPage(): Promise<Tab>;
  newCDPSession(tab: Tab): Promise<Session>;
  close(): Promise<void>;
}
interface Browser {
  newContext(options: object): Promise<Context>;
  close(): Promise<void>;
}

/** This function serves the build with gzip, as GitHub Pages does. */
async function serve(out: string, base: string): Promise<Server> {
  const root = resolve(out);
  const server = createServer((request, reply) => {
    const path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
    const file = resolve(root, path.slice(base.length) || "index.html");
    if (!path.startsWith(base) || !file.startsWith(root + sep) || !existsSync(file)) {
      reply.writeHead(404).end();
      return;
    }
    reply.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "content-encoding": "gzip" }).end(gzipSync(readFileSync(file)));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return server;
}

/** This function starts a page one time in a new context, so its cache is empty. A file of another origin does not load, because its server is not a part of the measure. */
async function timedStart(browser: Browser, url: string, c: DeviceClass): Promise<TimedRun> {
  const context = await browser.newContext({ viewport: { width: c.screen.width, height: c.screen.height }, deviceScaleFactor: c.screen.scale });
  const tab = await context.newPage();
  const { host } = new URL(url);
  await tab.route((to) => to.host !== host, (route) => route.abort());
  await tab.addInitScript(() => {
    const tasks: number[] = [];
    Object.assign(globalThis, { pageStartTasks: tasks });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) tasks.push(entry.duration);
    }).observe({ type: "longtask", buffered: true });
  });
  const session = await context.newCDPSession(tab);
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", { offline: false, latency: c.rttMs, downloadThroughput: c.bytesPerMs * 1000, uploadThroughput: c.bytesPerMs * 1000 });
  await session.send("Emulation.setCPUThrottlingRate", { rate: c.cpuSlowdown });
  await tab.goto(url, { waitUntil: "load", timeout: 120_000 });
  await tab.waitForTimeout(SETTLE_MS);
  const run = await tab.evaluate(() => ({
    startMs: (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).domContentLoadedEventEnd,
    // A task shorter than 50 ms is not a long task, so a page with no entry has a longest task below 50 ms.
    taskMs: Math.max(50, ...(globalThis as unknown as { pageStartTasks: number[] }).pageStartTasks),
  }));
  await context.close();
  return run;
}

const [out, list] = process.argv.slice(2);
if (out === undefined || list === undefined) throw new Error("Give the out dir of the build, and the pages with commas between them.");
const printer = createPrinter({ out: process.stdout, err: process.stderr });
const base = `${(process.env["SITE_BASE"] ?? "").replace(/\/$/, "")}/`;
const load = createRequire(join(process.env["PLAYWRIGHT_DIR"] ?? process.cwd(), "index.js"));
const { chromium } = load("playwright-core") as { chromium: { launch(options: { readonly channel: string }): Promise<Browser> } };
const pages = list.split(",").map((p) => p.trim()).filter((p) => p !== "");
if (pages.length === 0) throw new Error("The list of the pages is empty.");
const call = callerOf(pageStartModule({ pages, base, read: (name) => readFileSync(join(out, name), "utf8") }));

const server = await serve(out, base);
const browser = await chromium.launch({ channel: process.env["BROWSER_CHANNEL"] ?? "chrome" });
let ok = true;
try {
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}${base}`;
  // The first page of a new browser also starts the processes of the browser. So one start goes before the measured ones, and it has no verdict.
  const warm = await timedStart(browser, `${origin}${pages[0]}`, DEVICE_CLASSES[0]!);
  printer.line(`The start that warms the browser, with no verdict: ${Math.round(warm.startMs)} ms.`);
  for (const page of pages)
    for (const c of DEVICE_CLASSES) {
      const runs: TimedRun[] = [];
      for (let i = 0; i < TIMED_RUNS; i++) runs.push(await timedStart(browser, `${origin}${page}`, c));
      const verdict = (await call(["pages", "timed"], { page, device: c.name, runs })) as { ok: boolean; start: string; task: string };
      ok &&= verdict.ok;
      const text = (key: keyof TimedRun): string => runs.map((r) => Math.round(r[key])).join(", ");
      printer.line(`${page} on the ${c.name}: start ${text("startMs")} ms, limit ${c.limits.startMs}: ${verdict.start}. Longest task ${text("taskMs")} ms, limit ${c.limits.taskMs}: ${verdict.task}.`);
    }
} finally {
  await browser.close();
  server.close();
}
printer.line(ok ? "Each timed start is inside its limits." : "A timed start is over a limit, or it has no read.");
process.exitCode = ok ? 0 : 1;

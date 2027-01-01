import { gzipSync } from "node:zlib";
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { callerOf } from "@procedures/client/browser";
import * as fc from "fast-check";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { checkPage, DEVICE_CLASSES, firstLoad, loadOf, timedVerdict, TIMED_RUNS } from "./page-start.ts";
import { pageStartModule, type BuiltSite } from "./page-start-procedures.ts";

const telemetry = captureTelemetry();
const unregister = telemetry.register();
beforeEach(() => telemetry.reset());
afterAll(async () => {
  unregister();
  await telemetry.shutdown();
});

/** This function gives a text that gzip does not make small, with a length of `n` characters. Each call gives the same text. */
function noise(n: number): string {
  const random = mulberry32(1);
  let out = "";
  while (out.length < n) out += Math.floor(random() * 2 ** 32).toString(36);
  return out.slice(0, n);
}

const HTML = `<!doctype html><head>
<link href="https://fonts.example/css2?family=A" rel="stylesheet" />
<!-- <script src="/site/assets/old.js"></script> -->
<script type="module" crossorigin src="/site/assets/main.js"></script>
<link rel="modulepreload" crossorigin href="/site/assets/shared.js">
<link rel="stylesheet" crossorigin href="/site/assets/style.css"></head>`;

const site = (files: Readonly<Record<string, string>> = {}): BuiltSite => {
  const all: Record<string, string> = {
    "index.html": HTML,
    "assets/main.js": 'import{a as b}from"./shared.js";const later=()=>import("./later.js");',
    "assets/shared.js": 'import"./deep.js";export const a=1;',
    "assets/deep.js": "export{};",
    "assets/later.js": noise(900_000),
    "assets/style.css": "a{}",
    ...files,
  };
  return {
    pages: ["index.html"],
    base: "/site/",
    read: (name) => {
      const text = all[name];
      if (text === undefined) throw new Error(`The build has no file ${name}.`);
      return text;
    },
  };
};
const load = (s: BuiltSite) => firstLoad("index.html", s.base, s.read);
const names = async (s: BuiltSite) => (await load(s)).map((f) => f.name);

describe("the first load of a built page", () => {
  it("has the HTML, the scripts with their static imports, and the style sheets", async () => {
    expect((await load(site())).map((f) => [f.name, f.kind, f.level])).toEqual([
      ["index.html", "html", 1],
      ["assets/main.js", "script", 2],
      ["assets/shared.js", "script", 2],
      ["assets/deep.js", "script", 3],
      ["assets/style.css", "style", 2],
    ]);
  });

  it("counts the gzip bytes of each file, and the style sheet is a part of the count", async () => {
    const css = noise(50_000);
    const more = loadOf(await load(site({ "assets/style.css": css }))).bytes - loadOf(await load(site())).bytes;
    expect(more).toBe(gzipSync(css).length - gzipSync("a{}").length);
  });

  it("stops at a file that the build does not have, and at a file that is not under the path of the site", async () => {
    await expect(load(site({ "assets/deep.js": 'import"./gone.js";' }))).rejects.toThrow("assets/gone.js");
    await expect(firstLoad("index.html", "/other/", site().read)).rejects.toThrow("not under /other/");
  });

  it("counts a classic script, a script with `async`, and a file that two tags name one time", async () => {
    const html = `${HTML}<script src="/site/classic.js"></script><script async src="/site/late.js"></script><script src="/site/classic.js"></script><link rel="stylesheet" href="/site/assets/style.css">`;
    expect(await names(site({ "index.html": html, "classic.js": "let a", "late.js": "let b" }))).toEqual(["index.html", "assets/main.js", "classic.js", "late.js", "assets/shared.js", "assets/deep.js", "assets/style.css"]);
  });

  it("reads each form of a tag and of a start that a browser reads", async () => {
    const html = `<link rel=stylesheet href=/site/assets/style.css><script type='module' src='/site/one.js'></script>
<script type="importmap">{"imports":{"lib":"/site/lib.js"}}</script><script type="module">import "./two.js"; import("./assets/later.js");</script>`;
    expect(await names(site({ "index.html": html, "one.js": 'import{a}from"lib";', "two.js": "", "lib.js": "" }))).toEqual(["index.html", "one.js", "two.js", "lib.js", "assets/style.css"]);
  });

  it("reads no script of a comment, and no other link or inline script", async () => {
    const html = '<!-- <script src="/site/old.js"></script> --><link rel="icon" href="/site/i.svg"><script>let a</script>';
    expect(await names(site({ "index.html": html }))).toEqual(["index.html"]);
  });

  it("gives a module the level of the first file that names it", async () => {
    const files = await load(site({ "assets/deep.js": 'import"./deeper.js";import"./main.js";', "assets/deeper.js": "" }));
    expect(files.filter((f) => f.kind === "script").map((f) => [f.name, f.level])).toEqual([["assets/main.js", 2], ["assets/shared.js", 2], ["assets/deep.js", 3], ["assets/deeper.js", 4]]);
  });
});

describe("the budget of a page", () => {
  it("is over each limit of bytes when a style sheet alone is too large", async () => {
    const over = checkPage("index.html", await load(site({ "assets/style.css": noise(700_000) }))).filter((c) => !c.ok);
    expect(over.map((c) => `${c.device} ${c.measure}`)).toEqual(["phone bytes", "phone startMs", "slow computer bytes", "slow computer startMs"]);
  });

  it("gives no pass to a page with no script or with no style sheet", async () => {
    const html = HTML.replace(/<link rel="stylesheet"[^>]*>/, "");
    const bare = await load(site({ "index.html": html }));
    const empty = await load(site({ "index.html": "<p>" }));
    expect(() => checkPage("index.html", bare)).toThrow("no style");
    expect(() => checkPage("index.html", empty)).toThrow("no script");
  });

  it("has the numbers that DevTools applies: 180, 50 and 1,012.5 bytes for each millisecond", () => {
    expect(DEVICE_CLASSES.map((c) => [c.name, c.rttMs, c.bytesPerMs])).toEqual([["phone", 562.5, 180], ["slow computer", 2000, 50], ["headset", 165, 1012.5]]);
  });
});

describe("the verdict of timed runs", () => {
  it("is a pass only for five near runs below the limit", () => {
    expect(timedVerdict([900, 910, 905, 920, 915], 1000)).toBe("inside");
    expect(timedVerdict([1100, 1110, 1105, 1120, 1300], 1000)).toBe("over");
    expect(timedVerdict([900, 910, 905, 1001, 915], 1000)).toBe("no read");
  });

  it("is no read for a noisy set, even when each run is below the limit", () => {
    expect(timedVerdict([400, 410, 405, 950, 415], 1000)).toBe("no read");
    expect(timedVerdict([900, 900, 900, 900], 1000)).toBe("no read");
    expect(timedVerdict([900, 900, 900, 900, Number.NaN], 1000)).toBe("no read");
  });

  it("is never a pass when a run is above the limit", () => {
    fc.assert(
      fc.property(fc.array(fc.double({ min: 0, max: 5000, noNaN: true }), { minLength: TIMED_RUNS, maxLength: 9 }), fc.double({ min: 1, max: 5000, noNaN: true }), (runs, limit) => {
        if (runs.some((v) => v > limit)) expect(timedVerdict(runs, limit)).not.toBe("inside");
      }),
      { seed: 1229 },
    );
  });
});

describe("the typed calls of the budget", () => {
  it("pass a light site, with a span, a duration and the size of each page", async () => {
    const answer = (await callerOf(pageStartModule(site()))(["pages", "start"], {})) as { ok: boolean; checks: unknown[] };
    expect(answer.ok).toBe(true);
    expect(answer.checks).toHaveLength(9);
    expect((await telemetry.spans()).map((s) => s.name)).toEqual(["pages.start"]);
    expect((await telemetry.metricPoints()).map((p) => p.name)).toEqual(expect.arrayContaining(["page_start.call.duration", "page_start.size"]));
    expect(await telemetry.logRecords()).toHaveLength(0);
  });

  it("fail a heavy site, and log each measure that is over its limit", async () => {
    const answer = (await callerOf(pageStartModule(site({ "assets/deep.js": noise(1_200_000) })))(["pages", "start"], {})) as { ok: boolean; checks: { ok: boolean }[] };
    expect(answer.ok).toBe(false);
    const logs = await telemetry.logRecords();
    expect(logs).toHaveLength(answer.checks.filter((c) => !c.ok).length);
    expect(String(logs[0]!.body)).toContain("index.html is over its budget on the phone");
  });

  it("throw for a build with no page", async () => {
    await expect(callerOf(pageStartModule({ ...site(), pages: [] }))(["pages", "start"], {})).rejects.toThrow("no page");
  });

  it("judge the timed runs of a page, and log a set with no read", async () => {
    const call = callerOf(pageStartModule(site()));
    const runs = Array.from({ length: TIMED_RUNS }, () => ({ startMs: 2000, taskMs: 400 }));
    expect(await call(["pages", "timed"], { page: "index.html", device: "phone", runs })).toEqual({ ok: true, start: "inside", task: "inside" });
    expect(await telemetry.logRecords()).toHaveLength(0);
    expect(await call(["pages", "timed"], { page: "index.html", device: "phone", runs: runs.slice(1) })).toMatchObject({ ok: false, start: "no read" });
    expect((await telemetry.logRecords()).map((l) => l.severityText?.toUpperCase())).toEqual(["ERROR"]);
  });
});

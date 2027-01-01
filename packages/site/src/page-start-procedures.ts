import { diagnostics } from "@mark1russell7/otel-ts/log";
import { metrics } from "@opentelemetry/api";
import { createProcedure, type ProcedureModule } from "@procedures/client/browser";
import { createProcedureTelemetry } from "@procedures/client/observed";
import * as z from "zod";
import { checkPage, DEVICE_CLASSES, firstLoad, loadOf, timedVerdict } from "./page-start.ts";

/** The scope of the spans, the metrics and the logs of the page budget. */
export const PAGE_START_SCOPE = "highways-page-start";
const log = diagnostics(PAGE_START_SCOPE);

const { observed } = createProcedureTelemetry({
  scope: PAGE_START_SCOPE,
  durationMetric: "page_start.call.duration",
  durationDescription: "The duration of each typed call of the page budget, in seconds.",
  failureEvent: "page_start.call.failed",
  failureBody: (method, errorType) => `The call ${method} failed with ${errorType}.`,
});

/** A built site: the names of its pages, its path, and a function that gives the text of one file. */
export interface BuiltSite {
  readonly pages: readonly string[];
  readonly base: string;
  readonly read: (name: string) => string;
}

const measure = z.enum(["bytes", "startMs", "taskMs"]);
const file = z.object({ name: z.string(), kind: z.enum(["html", "script", "style"]), bytes: z.number(), textBytes: z.number(), level: z.number() });
const check = z.object({ page: z.string(), device: z.string(), measure, value: z.number(), limit: z.number(), ok: z.boolean() });

/**
 * This function gives the operations of the page budget as typed calls.
 *
 * - `pages.start`: the first load of each page of the build and its cost on each class of device, with no browser.
 * - `pages.timed`: the verdict of the timed runs of one page on one class of device. Only `inside` is a pass.
 */
export function pageStartModule(site: BuiltSite): ProcedureModule {
  const start = createProcedure()
    .path(["pages", "start"])
    .input(z.object({}))
    .output(z.object({ ok: z.boolean(), pages: z.array(z.object({ page: z.string(), bytes: z.number(), files: z.array(file) })), checks: z.array(check) }))
    .handler(() => observed("pages.start", async () => {
      if (site.pages.length === 0) throw new Error("The build has no page, so the budget has no read.");
      const size = metrics.getMeter(PAGE_START_SCOPE).createGauge("page_start.size", { unit: "By", description: "The bytes of the first load of a page, with gzip." });
      const pages = await Promise.all(site.pages.map(async (page) => {
        const files = await firstLoad(page, site.base, site.read);
        const { bytes } = loadOf(files);
        size.record(bytes, { "page.name": page });
        return { page, bytes, files };
      }));
      const checks = pages.flatMap(({ page, files }) => checkPage(page, files));
      const over = checks.filter((c) => !c.ok);
      for (const c of over) log.error(`The page ${c.page} is over its budget on the ${c.device}: ${c.measure} is ${Math.round(c.value)}, and the limit is ${c.limit}.`, { "page.name": c.page, "device.class": c.device });
      return { ok: over.length === 0, pages, checks };
    }))
    .build();
  const timed = createProcedure()
    .path(["pages", "timed"])
    .input(z.object({ page: z.string(), device: z.enum(DEVICE_CLASSES.map((c) => c.name)), runs: z.array(z.object({ startMs: z.number(), taskMs: z.number() })) }))
    .output(z.object({ ok: z.boolean(), start: z.enum(["inside", "over", "no read"]), task: z.enum(["inside", "over", "no read"]) }))
    .handler(({ page, device, runs }) => observed("pages.timed", () => {
      const { limits } = DEVICE_CLASSES.find((c) => c.name === device)!;
      const verdict = { start: timedVerdict(runs.map((r) => r.startMs), limits.startMs), task: timedVerdict(runs.map((r) => r.taskMs), limits.taskMs) };
      const ok = verdict.start === "inside" && verdict.task === "inside";
      if (!ok) log.error(`The timed runs of ${page} on the ${device} are no pass. The start is "${verdict.start}", and the longest task is "${verdict.task}".`, { "page.name": page, "device.class": device });
      return { ok, ...verdict };
    }))
    .build();
  return { name: "pages", procedures: [start, timed] };
}

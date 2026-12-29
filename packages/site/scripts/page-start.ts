// The gate on the size of each page. `pnpm run build` starts it after each build, so it runs in each pull request and before each deploy.
// Start: `node scripts/page-start.ts [out dir]`. The default folder is `dist`. The variable `SITE_BASE` is the path of the site, as in the build.
// The exit code is 1 when a page is over a limit. The gate opens no browser. `page-start-timed.ts` measures the time in a browser.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createPrinter } from "@mark1russell7/text/print";
import { callerOf } from "@procedures/client/browser";
import type { PageCheck, PageFile } from "../src/page-start.ts";
import { pageStartModule } from "../src/page-start-procedures.ts";

const out = process.argv[2] ?? "dist";
const printer = createPrinter({ out: process.stdout, err: process.stderr });
const base = `${(process.env["SITE_BASE"] ?? "").replace(/\/$/, "")}/`;
const pages = readdirSync(out).filter((name) => name.endsWith(".html")).sort();
const call = callerOf(pageStartModule({ pages, base, read: (name) => readFileSync(join(out, name), "utf8") }));

const answer = (await call(["pages", "start"], {})) as { ok: boolean; pages: { page: string; bytes: number; files: PageFile[] }[]; checks: PageCheck[] };
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
for (const { page, bytes, files } of answer.pages) {
  const styles = files.filter((f) => f.kind === "style").reduce((n, f) => n + f.bytes, 0);
  printer.line(`${page}: ${whole.format(bytes)} B in ${files.length} files. The style sheets are ${whole.format(styles)} B of it.`);
}
for (const c of answer.checks) {
  const unit = c.measure === "bytes" ? "B" : "ms";
  const line = `${c.ok ? "inside" : "OVER"} ${c.page} on the ${c.device}: ${c.measure} ${whole.format(c.value)} ${unit}, limit ${whole.format(c.limit)} ${unit}`;
  if (c.ok) printer.line(line);
  else printer.warn(line);
}
printer.line(answer.ok ? "Each page is inside its budget." : "A page is over its budget. Load the code that only a later view needs at that view, or keep it in the worker.");
process.exitCode = answer.ok ? 0 : 1;

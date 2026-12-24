/**
 * The probe of the objective selector. The site check starts it in a browser on the strategies page and on the atlas page.
 *
 * The probe picks an objective and a target gap. Each pick must change the order of the routers, and the address must keep the pick.
 * The site check reads this TypeScript file directly, as it does with `check-probe.ts`.
 */

// The site check gives these helpers to the probe.
declare const check: (name: string, ok: unknown, detail?: unknown) => boolean;
declare const until: <T>(fn: () => T | Promise<T>, ms?: number) => Promise<T>;
declare const $: (selector: string) => Element | null;
declare const $$: (selector: string) => Element[];
declare const click: (target: string | Element) => void;

const text = (selector: string): string => $(selector)?.textContent ?? "";
/** The cards are on the strategies page only. The atlas page has one table for each step. */
const cards = $("#grid") !== null;
/** This function gives the names of the routers in their order on the page. */
function routers(): string {
  if (cards) return $$("#grid .sc-card").flatMap((c) => (c.querySelector(".sc-step")?.textContent === "router" ? [c.querySelector("h3")?.textContent ?? ""] : [])).join(" ");
  const table = $$("#orders details").find((d) => d.querySelector("summary code")?.textContent === "router");
  return [...(table?.querySelectorAll("tbody th code") ?? [])].map((c) => c.textContent).join(" ");
}
const picked = (name: string): string => ($(`#objective input[name="${name}"]:checked`) as HTMLInputElement | null)?.value ?? "none";
/** This function picks one radio button, and it gives the order of the routers after the page shows another one. */
async function pick(name: string, value: string): Promise<string> {
  const before = routers();
  const button = $(`#objective input[name="${name}"][value="${value}"]`);
  check(`the selector has ${name} ${value}`, button !== null, text("#objective"));
  if (button !== null) click(button);
  check(`${name} ${value} gives another order of the routers`, await until(() => routers() !== before && routers() !== ""), routers());
  return routers();
}

check("the selector has the objectives and the target gaps", $$('#objective input[name="objective"]').length === 4 && $$('#objective input[name="gap"]').length === 4, text("#objective"));
check("a target gap needs an objective", $$('#objective input[name="gap"]:disabled').length === 4, $$('#objective input[name="gap"]:disabled').length);

const ink = await pick("objective", "ink");
check("the address keeps the objective", location.search === "?objective=ink", location.search);
check("the focus stays on the pick", (document.activeElement as HTMLInputElement | null)?.value === "ink", document.activeElement?.outerHTML);
const wide = await pick("gap", "16");
check("the address keeps the target gap", location.search === "?objective=ink&gap=16", location.search);
check("the selector shows the pick", picked("objective") === "ink" && picked("gap") === "16", `${picked("objective")} ${picked("gap")}`);
const near = await pick("gap", "4");
check("each target gap has an order of its own", new Set([ink, wide, near]).size === 3, near);
await pick("objective", "crossings");
check("a new objective keeps the target gap", location.search === "?objective=crossings&gap=4", location.search);

if (cards) {
  check("each ranked card shows its place and its setting", $$("#grid .sc-rank strong").length > 0, text("#grid .sc-rank"));
  check("the link to the atlas has the pick", ($("#atlas-link") as HTMLAnchorElement | null)?.href.includes("?objective=crossings&gap=4") === true, $("#atlas-link")?.outerHTML);
} else {
  const spec = JSON.parse(text("#order-spec pre code") || "{}") as { schema?: string; id?: string };
  check("the page shows the objective as data", spec.schema === "layout-objective/1" && spec.id === "crossings/4", text("#order-spec pre"));
}

export {};

import { getStrategy, makeFixture, strategyKey, type Graph, type Step, type Strategy } from "@mark1russell7/highways";
import benchText from "../content/bench.md?raw";
import demoText from "../content/demo.md?raw";
import levelsText from "../content/levels.md?raw";
import noBenchText from "../content/nobench.md?raw";
import readme from "../../../README.md?raw";
import { benchLabel } from "./bench-label.ts";
import type * as CurveCode from "./curve-code.ts";
import type { PageBenchRow } from "./bench-rows.ts";
import { html, inline, README, sectionOf } from "./content.ts";
import { COMPARE_STRATEGIES } from "./compare-registry.ts";
import { OPT_IN_NOTES, OPT_IN_TAG } from "./opt-in.ts";
import { demoPickers, groupKey, PICK_LABELS, type DemoPick, type DemoPicker } from "./demo-data.ts";
import { cleanDemoOptions, DEMO_FIXTURES, formatSettings, GENERATED, hasSettings, parseSettings, pickOfSettings, type DemoSettings, type RuleStep } from "./demo-link.ts";
import { measureRows, shortMeasures } from "./demo-measures.ts";
import { genPanel } from "./gen-controls.ts";
import { cleanGen, genGraph, writeGen, type GenSpec } from "./generated.ts";
import { optionSet, type OptionValue } from "./option-control.ts";
import { controlOptions } from "./options.ts";
import type { RouteDone, RouteReply } from "./protocol.ts";
import { RouteQueue } from "./route-queue.ts";
import "./style.css";
import { MapView, type BundleView } from "./view.ts";
import { errorMessage, escapeAttribute as esc } from "@mark1russell7/text";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page has no element "${id}".`);
  return el as T;
};

// The registry of the core gives a picker for each step, so a new strategy or step shows up here with no edit.
const PICKERS = demoPickers();
const pickerOf = (step: Step): DemoPicker => PICKERS.find((p) => p.step === step)!;
const ROUTERS = pickerOf("router").names.map((name) => getStrategy(COMPARE_STRATEGIES, "router", name));
// The steps whose rule a router reads with an option, for example the grouping rule of `sections`. Only such a router uses the pick.
const RULE_STEPS = PICKERS.map((p) => p.step).filter((step): step is RuleStep => step !== "router" && ROUTERS.some((r) => strategyKey(r, step)));
const fmt = new Intl.NumberFormat("en-US");

/** The state of the page: the settings of the link, and the parts of the view that the link does not keep. */
interface State extends DemoSettings {
  fixture: string;
  gen: GenSpec;
  router: string;
  picks: Record<RuleStep, string>;
  options: DemoSettings["options"];
  bundles: BundleView;
  level: number;
  follow: boolean;
  selected: string | undefined;
}

/** This function gives the settings of the link as parts of the state that can change. */
const settingsOf = (hash: string): Pick<State, keyof DemoSettings> => {
  const s = parseSettings(hash);
  return { ...s, picks: { ...s.picks } };
};
const state: State = { ...settingsOf(location.hash), bundles: "unpack", level: -1, follow: true, selected: undefined };

/** This function gives the pick of the state for the worker. */
const pickOf = (router: string = state.router, highway: string = state.picks.highway, options: DemoSettings["options"] = state.options): DemoPick =>
  pickOfSettings({ router, picks: { ...state.picks, highway }, options });

const queue = new RouteQueue({
  start: (reply, fail) => {
    const worker = new Worker(new URL("./route.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", (e: MessageEvent<RouteReply>) => reply(e.data));
    worker.addEventListener("error", (e) => fail(e.message || "The worker stopped."));
    return worker;
  },
});

/** This function gives the name of a board for the cache: the fixture, or the hash keys of the generated board. */
const boardKey = (fixture: string): string => (fixture === GENERATED ? `${GENERATED}:${writeGen(state.gen).toString()}` : fixture);

/** This function gives the key of a route in the queue: the board and each part of the pick. */
const keyOf = (pick: DemoPick): string => JSON.stringify([boardKey(state.fixture), pick]);

const route = (pick: DemoPick, urgent: boolean): Promise<RouteReply> =>
  queue.ask(keyOf(pick), { fixture: state.fixture, pick, ...(state.fixture === GENERATED ? { gen: state.gen } : {}) }, urgent);

/** This function writes the settings into the URL hash. The name of a section in the hash stays, as long as the settings are the first ones. */
function writeLink(): void {
  $("copy-said").textContent = "";
  const hash = formatSettings(state);
  if (location.hash === hash || (hash === "" && !hasSettings(location.hash))) return;
  history.replaceState(null, "", hash === "" ? location.pathname + location.search : hash);
}

const graphs = new Map<string, Graph>();
function graphOf(name: string): Graph {
  const key = boardKey(name);
  let g = graphs.get(key);
  if (!g) {
    // The registry of the core makes a generated board in less than a millisecond, so the page draws it at once. The worker makes the same board.
    g = name === GENERATED ? genGraph(state.gen) : makeFixture(DEMO_FIXTURES.find((f) => f.name === name)!);
    graphs.set(key, g);
  }
  return g;
}

// The parts of the page.
const view = new MapView(
  $("map"),
  (node) => {
    state.selected = node === state.selected ? undefined : node;
    render();
  },
  (level) => showLevel(level),
);

$("tagline").innerHTML = inline("Edge routing for large graphs, with a hierarchy of highways, bundles and zoom levels.");
$("demo-help").innerHTML = html(demoText);
$("idea-body").innerHTML = html(README.idea);
$("segments-body").innerHTML = html(README.segments);
$("routers-body").innerHTML = html(README.routers);

const routerRow = $("routers");
for (const r of ROUTERS) {
  const optIn = OPT_IN_NOTES[r.name] !== undefined;
  // The tag stands once, before the first opt-in router. Each opt-in router comes after each built-in router.
  if (optIn && routerRow.querySelector(".router-tag") === null) {
    const tag = document.createElement("span");
    tag.className = "tag opt-in router-tag";
    tag.textContent = OPT_IN_TAG;
    routerRow.append(tag);
  }
  const b = document.createElement("button");
  b.type = "button";
  b.role = "radio";
  b.className = optIn ? "exit opt-in" : "exit";
  b.dataset["router"] = r.name;
  b.textContent = r.name;
  b.title = r.describe;
  b.addEventListener("click", () => pickRouter(r.name));
  routerRow.append(b);
}
routerRow.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  const i = ROUTERS.findIndex((r) => r.name === state.router);
  const j = (i + (e.key === "ArrowRight" ? 1 : ROUTERS.length - 1)) % ROUTERS.length;
  pickRouter(ROUTERS[j]!.name);
  routerRow.querySelector<HTMLButtonElement>(`[data-router="${ROUTERS[j]!.name}"]`)?.focus();
  e.preventDefault();
});

// A router name in the table of routers picks that router on the map.
for (const code of $("routers-body").querySelectorAll("td:first-child code")) {
  const name = code.textContent ?? "";
  if (!ROUTERS.some((r) => r.name === name)) continue;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "table-pick";
  b.title = `Show ${name} on the map`;
  b.append(code.cloneNode(true));
  b.addEventListener("click", () => {
    pickRouter(name);
    $("map").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  });
  code.replaceWith(b);
}

const fixtureSelect = $<HTMLSelectElement>("fixture");
for (const f of DEMO_FIXTURES) {
  const o = document.createElement("option");
  o.value = f.name;
  o.textContent = `${f.name} (${fmt.format(f.nodes)} nodes)`;
  fixtureSelect.append(o);
}
fixtureSelect.append(new Option("Generated: a family, a seed and its dimensions", GENERATED));
fixtureSelect.value = state.fixture;
fixtureSelect.addEventListener("change", () => {
  state.fixture = fixtureSelect.value;
  state.selected = undefined;
  genBoard();
  update();
});

/** This function shows the controls of the generated board. */
function genBoard(): void {
  const field = $("gen-board");
  field.hidden = state.fixture !== GENERATED;
  field.replaceChildren(
    ...(state.fixture === GENERATED
      ? [
          genPanel("demo", state.gen, (spec) => {
            state.gen = cleanGen(spec);
            state.selected = undefined;
            genBoard();
            update();
          }),
        ]
      : []),
  );
}
genBoard();
// A link of the page to other settings, or the Back button, sets the controls and routes again.
addEventListener("hashchange", () => {
  if (!hasSettings(location.hash)) return;
  const before = formatSettings(state);
  Object.assign(state, settingsOf(location.hash));
  if (formatSettings(state) === before) return;
  state.selected = undefined;
  fixtureSelect.value = state.fixture;
  for (const [step, select] of selects) select.value = state.picks[step];
  genBoard();
  options(true);
  void update();
});

/** This function gives the list of a step. A step without a list in the page gets a new field before the options. */
function pickSelect(step: Step): HTMLSelectElement {
  const old = document.getElementById(`pick-${step}`);
  if (old) return old as HTMLSelectElement;
  const field = document.createElement("div");
  field.className = "field";
  field.id = `pick-${step}-field`;
  const label = document.createElement("label");
  label.htmlFor = `pick-${step}`;
  label.textContent = PICK_LABELS[step];
  const select = document.createElement("select");
  select.id = `pick-${step}`;
  field.append(label, select);
  $("demo-options").before(field);
  return select;
}

// A list for each step other than the router, for example the highway plan, the grouping rule, the room strategy and the curve.
const selects = new Map<RuleStep, HTMLSelectElement>();
for (const picker of PICKERS) {
  if (picker.step === "router") continue;
  const step = picker.step;
  const select = pickSelect(step);
  if (picker.none) select.append(new Option(picker.none, ""));
  for (const name of picker.names) {
    const o = new Option(name, name);
    o.title = getStrategy(COMPARE_STRATEGIES, step, name).describe;
    select.append(o);
  }
  select.value = state.picks[step];
  select.addEventListener("change", () => {
    state.picks[step] = select.value;
    // The curve changes only the drawing. The other steps change the routes.
    if (step === "curve") {
      options();
      writeLink();
      render();
    } else update();
  });
  selects.set(step, select);
}

/** This function gives the strategies of the state whose options the panel shows, with the step of each one. */
function chosen(): { step: Step; strategy: Strategy<Step, object> }[] {
  const out: { step: Step; strategy: Strategy<Step, object> }[] = [];
  const router = ROUTERS.find((r) => r.name === state.router)!;
  if (state.picks.highway) out.push({ step: "highway", strategy: getStrategy(COMPARE_STRATEGIES, "highway", state.picks.highway) });
  else {
    out.push({ step: "router", strategy: router });
    for (const step of RULE_STEPS) if (strategyKey(router, step) && state.picks[step]) out.push({ step, strategy: getStrategy(COMPARE_STRATEGIES, step, state.picks[step]) });
  }
  if (state.picks.room) out.push({ step: "room", strategy: getStrategy(COMPARE_STRATEGIES, "room", state.picks.room) });
  out.push({ step: "curve", strategy: getStrategy(COMPARE_STRATEGIES, "curve", state.picks.curve) });
  // The whole strategy shows only its controls. The options of `pipeline` are the picks of the other lists.
  const whole = state.picks.whole ? getStrategy(COMPARE_STRATEGIES, "whole", state.picks.whole) : undefined;
  if (whole && controlOptions(whole).length > 0) out.push({ step: "whole", strategy: whole });
  return out;
}

/**
 * This function sets one option of one strategy. The value `undefined` sets the default. A curve option changes only the drawing.
 * A slider calls it at each move, so the old picture stays until the new routes come.
 */
function setOption(step: Step, name: string, key: string, v: OptionValue): void {
  const own = { ...state.options[step]?.[name] };
  if (v === undefined) delete own[key];
  else own[key] = v;
  const before = formatSettings(state);
  state.options = cleanDemoOptions({ ...state.options, [step]: { ...state.options[step], [name]: own } });
  options();
  // A move of a slider in the same step of its range changes nothing.
  if (formatSettings(state) === before) return;
  if (step === "curve") {
    writeLink();
    render();
  } else void update(true);
}

/** The strategies whose controls the panel shows. The panel keeps its controls until this text changes, so a slider keeps the focus. */
let shownOptions = "";

/** This function writes the pickers and the options of the chosen strategies. With `fresh`, it makes each control again from the state. */
function options(fresh = false): void {
  const router = ROUTERS.find((r) => r.name === state.router)!;
  for (const step of RULE_STEPS) $(`pick-${step}-field`).classList.toggle("off", !strategyKey(router, step) || state.picks.highway !== "");
  $("pick-group-hint").textContent = state.picks.highway
    ? "The highway plan gives the routes, so the grouping rule does not act."
    : groupKey(router)
      ? `The router ${router.name} makes its zoom levels from this rule.`
      : "Only a router with zoom levels from a rule reads it, for example sections.";
  const body = $("demo-option-body");
  const list = chosen();
  const now = list.map((c) => `${c.step}/${c.strategy.name}`).join(" ");
  const again = fresh || now !== shownOptions;
  shownOptions = now;
  if (again) body.replaceChildren();
  let changed = 0;
  for (const { step, strategy } of list) {
    const set = again
      ? optionSet(`demo-${step}`, strategy, state.options[step]?.[strategy.name], (key, v) => setOption(step, strategy.name, key, v), `${step}: ${strategy.name}`, { slider: true })
      : undefined;
    if (set) body.append(set);
    changed += Object.keys(state.options[step]?.[strategy.name] ?? {}).length;
  }
  if (body.childElementCount === 0) body.textContent = "The chosen strategies have no options.";
  $("demo-option-count").textContent = changed > 0 ? `(${changed} changed)` : "";
  $<HTMLButtonElement>("demo-reset").disabled = changed === 0;
}
$("demo-reset").addEventListener("click", () => {
  state.options = {};
  options(true);
  void update(true);
});
$("copy-link").addEventListener("click", () => {
  writeLink();
  const said = $("copy-said");
  // A page with no right to the clipboard still has the link in its address.
  navigator.clipboard.writeText(location.href).then(
    () => (said.textContent = "The link is on the clipboard."),
    () => (said.textContent = "The address of this page is the link."),
  );
});

for (const input of document.querySelectorAll<HTMLInputElement>('input[name="bundles"]'))
  input.addEventListener("change", () => {
    if (input.checked) state.bundles = input.value as BundleView;
    render();
  });

const levelInput = $<HTMLInputElement>("level");
const follow = $<HTMLInputElement>("follow");
levelInput.addEventListener("input", () => {
  state.level = Number(levelInput.value);
  state.follow = false;
  follow.checked = false;
  render();
});
follow.addEventListener("change", () => {
  state.follow = follow.checked;
  render();
});
$("zoom-in").addEventListener("click", () => view.zoomBy(1.6));
$("zoom-out").addEventListener("click", () => view.zoomBy(1 / 1.6));
$("zoom-fit").addEventListener("click", () => view.fit(0));
$("level-field").insertAdjacentHTML("beforeend", `<div class="hint">${html(levelsText)}</div>`);

let current: RouteDone | undefined;
let control: RouteDone | undefined;
/** The same strategies with their default options, when an option differs from its default. */
let defaults: RouteDone | undefined;
let ticket = 0;

function pickRouter(name: string): void {
  // Only the name of a router of the core goes into the state. A router picks no highway plan.
  const router = ROUTERS.find((r) => r.name === name);
  if (!router) return;
  state.router = router.name;
  state.picks.highway = "";
  selects.get("highway")!.value = "";
  update();
}

/** The board of each reply: the fixture, or the board that a room strategy opened. The same reply gives the same board. */
const boards = new WeakMap<RouteDone, Graph>();
function boardOf(done: RouteDone | undefined): Graph {
  const graph = graphOf(state.fixture);
  if (!done?.nodes) return graph;
  let board = boards.get(done);
  if (!board) {
    board = { nodes: done.nodes, edges: graph.edges };
    boards.set(done, board);
  }
  return board;
}

/** This function scrolls the row on a phone, so that the chosen router is in view. */
function showChosenRouter(): void {
  const chosen = routerRow.querySelector<HTMLElement>('.exit[aria-checked="true"]');
  if (chosen === null) return;
  const row = routerRow.getBoundingClientRect();
  const box = chosen.getBoundingClientRect();
  if (box.left < row.left || box.right > row.right) routerRow.scrollLeft += box.left - row.left - (row.width - box.width) / 2;
}

// The web font changes the width of each router, so the row needs a second look when the font is ready.
void document.fonts.ready.then(showChosenRouter);

/** This function gives the text of an opt-in router, which has no section in the README. */
function optInMethod(name: string): string {
  const note = OPT_IN_NOTES[name];
  return note === undefined ? "" : `${getStrategy(COMPARE_STRATEGIES, "router", name).describe} ${OPT_IN_TAG}. ${note.text}`;
}

/** This function routes the chosen fixture with the chosen router, then draws the result. With `keep`, the old picture and its measures stay until the new routes come. */
async function update(keep = false): Promise<void> {
  const mine = ++ticket;
  writeLink();
  const graph = graphOf(state.fixture);
  for (const b of routerRow.querySelectorAll<HTMLButtonElement>(".exit")) {
    const on = b.dataset["router"] === state.router && state.picks.highway === "";
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
  }
  showChosenRouter();
  const method = $("method");
  const title = document.createElement("strong");
  const name = state.picks.highway || state.router;
  title.textContent = name;
  method.replaceChildren(title);
  if (state.picks.highway) method.insertAdjacentHTML("beforeend", ` ${esc(getStrategy(COMPARE_STRATEGIES, "highway", name).describe)} The function <code>follow</code> routes the plan.`);
  else method.insertAdjacentHTML("beforeend", inline(README.methods.get(state.router) ?? optInMethod(state.router)));
  options();
  const status = $("status");
  status.textContent = `Routing ${fmt.format(graph.edges.length)} edges with ${name}…`;
  status.hidden = keep && current !== undefined;
  $("stats").setAttribute("aria-busy", "true");
  if (!keep) {
    current = control = defaults = undefined;
    render();
  }
  const pick = pickOf();
  const line = pickOf("straight", "");
  // The defaults are worth a route only when an option differs. The default options of a room strategy open the board in their own way.
  const plain = Object.keys(pick.options ?? {}).length > 0 ? pickOf(state.router, state.picks.highway, {}) : undefined;
  queue.want([pick, line, ...(plain ? [plain] : [])].map(keyOf));
  const asked = [route(pick, true), route(line, true), plain ? route(plain, true) : undefined] as const;
  const reply = await asked[0];
  if (mine !== ticket) return;
  $("stats").setAttribute("aria-busy", "false");
  if (!reply.ok) {
    status.hidden = false;
    status.textContent = `The router failed: ${reply.error}`;
    current = undefined;
    render();
    return;
  }
  status.hidden = true;
  current = reply;
  if (!plain) defaults = undefined;
  const levels = reply.result.levels;
  if (levels) {
    levelInput.max = String(levels.length);
    if (state.level < 0 || state.level > levels.length) state.level = levels.length;
  }
  render();
  // The picture does not wait for the routes that the measures compare with.
  const [straight, base] = await Promise.all([asked[1], asked[2]]);
  if (mine !== ticket) return;
  control = straight.ok ? straight : undefined;
  defaults = base?.ok ? base : undefined;
  stats(boardOf(current), current);
  prefetch(graph);
}

/** This function routes the built-in routers of a small fixture in the background, so that a change of router is fast. An opt-in router routes only when the visitor picks it. */
function prefetch(graph: Graph): void {
  if (graph.nodes.length > 400) return;
  for (const r of ROUTERS) if (OPT_IN_NOTES[r.name] === undefined) void route(pickOf(r.name, ""), false);
}

/** The code of the curves. It loads at the first curve that is not straight, because the first drawing has straight curves. */
let curveCode: typeof CurveCode | undefined;
let curveLoad: Promise<void> | undefined;

/** This function loads the code of the curves one time, then it draws the map again. The page shows a load that fails, and the next drawing tries again. */
function loadCurves(): void {
  curveLoad ??= import("./curve-code.ts").then(
    (code) => {
      curveCode = code;
      render();
    },
    (error: unknown) => {
      curveLoad = undefined;
      $("status").hidden = false;
      $("status").textContent = `The curve did not load: ${errorMessage(error)}`;
    },
  );
}

function render(): void {
  if (state.picks.curve !== "straight" && curveCode === undefined) loadCurves();
  const done = current;
  const graph = boardOf(done);
  const shared = done?.segments !== undefined;
  const levels = done?.result.levels;
  $("bundle-field").classList.toggle("off", !shared);
  for (const i of document.querySelectorAll<HTMLInputElement>('input[name="bundles"]')) i.disabled = !shared;
  $("bundle-hint").textContent = shared
    ? `${fmt.format(done.segments!.segments.filter((s) => s.count > 1).length)} shared segments carry the edges.`
    : "This router gives no shared segments. Each edge has its own route.";
  $("level-field").classList.toggle("off", !levels);
  levelInput.disabled = !levels;
  follow.disabled = !levels;
  if (levels && !state.follow) levelInput.value = String(state.level);
  const curveOptions = state.options.curve?.[state.picks.curve];
  view.set({ graph, done, bundles: state.bundles, curve: state.picks.curve, curveCode, ...(curveOptions ? { curveOptions } : {}), level: state.follow ? "auto" : state.level, selected: state.selected });
  if (!levels) {
    $("level-name").textContent = "This router gives no zoom levels.";
    $("level-badge").hidden = true;
  }
  stats(graph, done);
}

function showLevel(level: number): void {
  const levels = current?.result.levels;
  const badge = $("level-badge");
  if (!levels) return;
  if (state.follow) levelInput.value = String(level);
  const text =
    level >= levels.length
      ? "Each edge"
      : `Level ${level}: ${fmt.format(levels[level]!.items.length)} items, ${fmt.format(levels[level]!.links.length)} links`;
  $("level-name").textContent = text;
  badge.textContent = text;
  badge.hidden = false;
}

function stats(graph: Graph, done: RouteDone | undefined): void {
  const dl = $("stats");
  $("live-line").innerHTML = (done ? shortMeasures(done, defaults) : [])
    .map((s) => `<span>${esc(s.label)} <b>${esc(s.value)}</b>${s.change ? ` <span class="${s.trend}">${esc(s.change)}</span>` : ""}</span>`)
    .join("");
  if (!done) {
    dl.innerHTML = "";
    return;
  }
  const line = state.router === "straight" && !state.picks.highway;
  const rows: [string, string][] = [
    ["Size", `${fmt.format(graph.nodes.length)} nodes, ${fmt.format(graph.edges.length)} edges`],
    ...measureRows(done, { straight: line ? undefined : control, defaults }).map((r): [string, string] => [
      r.label,
      `${r.fault === undefined ? esc(r.value) : `<span class="${r.fault ? "bad" : "ok"}">${esc(r.value)}</span>`}${r.notes.map((n) => `<span class="delta ${n.trend}">${esc(n.text)}</span>`).join("")}`,
    ]),
  ];
  if (state.selected) {
    const n = graph.edges.filter((e) => e.source.node === state.selected || e.target.node === state.selected).length;
    rows.push(["Selected", `${esc(state.selected)}, ${n} edges <button type="button" class="link" id="clear">Clear</button>`]);
  }
  dl.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  document.getElementById("clear")?.addEventListener("click", () => {
    state.selected = undefined;
    render();
  });
}

// The road: the steps of the status table of the README.
function road(): void {
  const rows = sectionOf(readme, "Status")
    .split(/\r?\n/)
    .map((l) => /^\|\s*(H\d+)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|$/.exec(l))
    .filter((m): m is RegExpExecArray => m !== null);
  $("road").innerHTML = rows
    .map(([, step, content, st]) => {
      const cls = st === "Done" ? "done" : st === "In progress" ? "now" : "later";
      return `<li class="${cls}"><span class="exit-no">${step}</span><span class="step-state">${st}</span><span class="step-text">${inline(content!)}</span></li>`;
    })
    .join("");
}

// The benchmark table, from the committed snapshot of one run of the workflow `Bench`. The build copies it into the site.
async function bench(): Promise<void> {
  const base = import.meta.env.BASE_URL;
  let rows: PageBenchRow[] = [];
  let meta: { sha?: string; date?: string; run?: number } = {};
  try {
    const r = await fetch(`${base}bench.json`);
    if (r.ok) rows = (await r.json()) as PageBenchRow[];
    const m = await fetch(`${base}bench-meta.json`);
    if (m.ok) meta = (await m.json()) as typeof meta;
  } catch {
    rows = [];
  }
  if (rows.length === 0) {
    $("bench-intro").innerHTML = html(noBenchText);
    return;
  }
  $("bench-intro").innerHTML = html(benchText);
  // The label always shows the run and the date of the snapshot. The build puts its date in the attribute `data-build-date`.
  const label = benchLabel(meta, $("bench-meta").dataset["buildDate"] ?? "");
  $("bench-meta").innerHTML = label.html;
  const warn = $("bench-stale");
  warn.innerHTML = label.warning;
  warn.hidden = label.warning === "";
  const fixtures = [...new Set(rows.map((r) => r.fixture))];
  const tabs = $("bench-tabs");
  let pick = fixtures.includes("mid-fanout") ? "mid-fanout" : fixtures[fixtures.length - 1]!;
  const draw = (): void => {
    tabs.innerHTML = "";
    for (const f of fixtures) {
      const b = document.createElement("button");
      b.type = "button";
      b.role = "tab";
      b.textContent = f;
      b.setAttribute("aria-selected", String(f === pick));
      b.addEventListener("click", () => {
        pick = f;
        draw();
      });
      tabs.append(b);
    }
    const list = rows.filter((r) => r.fixture === pick);
    const cols: { name: string; get: (r: PageBenchRow) => number; show: (v: number, r: PageBenchRow) => string }[] = [
      { name: "Time (ms)", get: (r) => r.ms, show: (v) => (v < 10 ? v.toFixed(1) : fmt.format(Math.round(v))) },
      { name: "Ink", get: (r) => r.quality.ink, show: (v) => fmt.format(Math.round(v)) },
      { name: "Crossings", get: (r) => r.quality.crossings, show: (v, r) => `${r.quality.crossingsEstimated ? "≈" : ""}${fmt.format(v)}` },
      { name: "Bends", get: (r) => r.quality.bends, show: (v) => v.toFixed(2) },
      { name: "Detour", get: (r) => r.quality.detour, show: (v) => v.toFixed(2) },
      { name: "Broken rules", get: (r) => r.violations, show: (v) => fmt.format(v) },
      // The paired arm (BENCH-GREEN): the time of the router over the time of `shared` in turn on the same CPU. Only a newer snapshot has it.
      ...(list.some((r) => r.paired)
        ? [{ name: "Time ÷ shared", get: (r: PageBenchRow) => r.paired?.ratio ?? Number.NaN, show: (v: number) => (Number.isNaN(v) ? "-" : v.toFixed(2)) }]
        : []),
    ];
    const best = cols.map((c) => Math.min(...list.map(c.get).filter((v) => !Number.isNaN(v))));
    const first = list[0];
    const head = `<tr><th scope="col">Router</th>${cols.map((c) => `<th scope="col">${c.name}</th>`).join("")}</tr>`;
    const body = list
      .map(
        (r) =>
          `<tr><th scope="row"><button type="button" class="table-pick" data-router="${esc(r.router)}" title="Show ${esc(r.router)} on the map"><code>${esc(r.router)}</code></button></th>${cols
            .map((c, i) => {
              const v = c.get(r);
              return `<td class="${v === best[i] && list.length > 1 ? "best" : ""}" data-label="${esc(c.name)}">${c.show(v, r)}</td>`;
            })
            .join("")}</tr>`,
      )
      .join("");
    $("bench-table").innerHTML = `<table class="num"><caption>${esc(pick)}${first ? `: ${fmt.format(first.nodes)} nodes, ${fmt.format(first.edges)} edges` : ""}</caption><thead>${head}</thead><tbody>${body}</tbody></table>`;
    for (const b of $("bench-table").querySelectorAll<HTMLButtonElement>("[data-router]"))
      b.addEventListener("click", () => {
        if (DEMO_FIXTURES.some((f) => f.name === pick)) {
          state.fixture = pick;
          fixtureSelect.value = pick;
          genBoard();
        }
        pickRouter(b.dataset["router"]!);
        $("map").scrollIntoView({ block: "center" });
      });
  };
  draw();
}

road();
void bench();
void update();

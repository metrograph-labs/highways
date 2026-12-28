// The page of the subway map: one canvas, a camera, and the zoom ladder of the package. The page holds no zoom rule.
import { frameAttribution } from "@mark1russell7/cartography";
import { dist, fromScreen, zoomMarkControl, zoomPlan, zoomViews, ZOOM_MARK_KINDS, type Point, type ZoomMarkKind, type ZoomPlan, type ZoomView } from "@mark1russell7/highways";
import { errorView } from "@mark1russell7/otel-ts/error-view";
import { tracedFetch } from "@mark1russell7/otel-ts/spans";
import { callerOf } from "@procedures/client/browser";
import { keepView, nodeNear, readHash, rungScale, towards, viewHash, zoomAt } from "./subway/camera.ts";
import { drawMap, mapScene, type MapPaint } from "./subway/draw.ts";
import type { LandFile, SubwayFile } from "./subway/file.ts";
import { textRoom } from "./subway/graph.ts";
import land from "./subway/land.json";
import { markOnPlane, markSchema, markToFile, type MarkFile } from "./subway/mark-file.ts";
import { subwayMap } from "./subway/map.ts";
import { SUBWAY_FRAME } from "./subway/plane.ts";
import { subwayModule } from "./subway/procedures.ts";
import url from "./subway/subway.json?url";
import { log, ZoomTrace, ZOOM_REST_MS } from "./subway/telemetry.ts";
import "./style.css";
import "./subway/subway.css";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`The page has no element "${id}".`);
  return el as T;
};
/** This function makes an element with a text and its children. It writes no HTML, so a text of a person stays a text. */
function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", ...children: Node[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.textContent = text;
  el.append(...children);
  return el;
}
const button = (text: string, run: () => void): HTMLButtonElement => {
  const el = make("button", text);
  el.type = "button";
  el.addEventListener("click", run);
  return el;
};

const ISSUES = "https://github.com/metrograph-labs/highways/issues/new";
/** The key of the marks of this browser. */
const STORE = "highways-subway-marks";
const KIND_TEXT: Readonly<Record<ZoomMarkKind, string>> = {
  "labels-overlap": "Two names are on top of each other",
  empty: "The map is empty or pale for a moment",
  "name-missing": "A name is missing",
  "name-flickers": "A name jumps or goes away while I zoom",
  "wrong-place": "A station is at the wrong place",
};
/** The kinds of marks that need one node. */
const NEEDS_NODE: readonly ZoomMarkKind[] = ["name-missing", "name-flickers", "wrong-place"];
/** The marks of the repository. The tests read the same files. */
const TEST_MARKS = Object.values(import.meta.glob("./subway/marks/*.json", { eager: true, import: "default" })).map((m) => markSchema.parse(m));
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const night = matchMedia("(prefers-color-scheme: dark)");
type Verdict = { readonly now: { readonly good: boolean; readonly text: string }; readonly older: { readonly good: boolean; readonly text: string } };

/** This function shows an error with its record, and writes the record to the log. */
const fail = (at: HTMLElement, text: string, error: unknown): void => at.replaceChildren(errorView(log.error(text, error)));

async function start(): Promise<void> {
  const reply = await tracedFetch(url);
  if (!reply.ok) throw new Error(`The data file answered with the status ${reply.status}.`);
  const file = (await reply.json()) as SubwayFile;
  const map = subwayMap(file);
  const { plane, ladder, graph } = map;
  const call = callerOf(subwayModule(map));
  const scene = mapScene(file, land as unknown as LandFile, plane);
  const trace = new ZoomTrace();
  const [canvas, box] = [$<HTMLCanvasElement>("map"), $("map-box")];

  // ----- The camera and the picture -----
  let plan: ZoomPlan = map.plan;
  let paint = readPaint();
  let view: ZoomView = { x: 0, y: 0, scale: 0.08, width: 1, height: 1 };
  let target: ZoomView | undefined;
  let film: readonly number[] = [];
  let by = "button";
  let waits = false;
  let last = 0;
  let rest: ReturnType<typeof setTimeout> | undefined;
  let spot: Point | undefined;
  let picking = false;

  function readPaint(): MapPaint {
    const css = getComputedStyle(document.documentElement);
    const color = (name: string): string => css.getPropertyValue(name).trim();
    const dark = css.colorScheme === "dark";
    return { dark, water: color("--sub-water"), land: color("--sub-land"), shore: color("--sub-shore"), ink: color("--ink"), muted: color("--muted"), route: color("--sub-route"), halo: color("--sub-land"), mark: color("--hi"), font: getComputedStyle(document.body).fontFamily };
  }

  const rungId = (v: ZoomView): string => plan.spans[plan.rungAt(v.scale)]!.rung.id;
  function show(next: ZoomView, why: string): void {
    const before = view;
    view = keepView(next, ladder);
    by = why;
    draw(before);
  }
  function draw(before: ZoomView = view): void {
    const from = performance.now();
    const frame = drawMap(canvas, plan, view, scene, paint, devicePixelRatio, spot);
    if (before.scale !== view.scale) {
      trace.frame({ scale: before.scale, rung: rungId(before) }, { scale: view.scale, rung: rungId(view) }, performance.now() - from, by);
      clearTimeout(rest);
      rest = setTimeout(() => trace.rest(), ZOOM_REST_MS + 10);
    }
    tellRung(frame.rung);
  }
  /** This function asks for one more frame of a move. */
  function ask(): void {
    if (waits) return;
    waits = true;
    requestAnimationFrame((now) => {
      waits = false;
      const share = Math.min(0.5, (now - last) / 90);
      last = now;
      const [scale, ...others] = film;
      if (scale !== undefined) {
        film = others;
        show({ ...view, scale }, "film");
      } else if (target !== undefined) {
        const next = towards(view, target, calm.matches ? 1 : share);
        const done = next === target;
        show(next, by);
        if (done) target = undefined;
      }
      if (film.length > 0 || target !== undefined) ask();
      else writeHash();
    });
  }
  function go(to: Partial<ZoomView>, why: string): void {
    film = [];
    target = keepView({ ...view, ...to }, ladder);
    by = why;
    last = performance.now() - 16;
    ask();
  }
  function stop(): void {
    target = undefined;
    film = [];
  }
  let hashTimer: ReturnType<typeof setTimeout> | undefined;
  function writeHash(): void {
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => history.replaceState(null, "", viewHash(view, plane)), 200);
  }
  const openHash = (): void => {
    const at = readHash(location.hash, plane);
    if (at !== undefined) go(at, "link");
  };
  addEventListener("hashchange", openHash);

  // ----- The steps -----
  const steps = plan.spans.map(({ rung }, i) => {
    const el = button(String(i + 1), () => go({ scale: rungScale(plan, i) }, "button"));
    el.title = rung.title;
    el.setAttribute("aria-label", `Step ${i + 1}: ${rung.title}`);
    $("steps").append(el);
    return el;
  });
  let told = -1;
  function tellRung(rung: number): void {
    // A length of the scale bar is 1, 2 or 5 times a power of ten metres.
    let metres = 1;
    for (const factor of [2, 2.5, 2, 2, 2.5, 2, 2, 2.5, 2, 2, 2.5, 2, 2, 2.5, 2]) if (metres * factor * view.scale <= 110) metres *= factor;
    $("scale").querySelector("i")!.style.width = `${metres * view.scale}px`;
    $("scale").querySelector("span")!.textContent = metres >= 1000 ? `${metres / 1000} km` : `${metres} m`;
    if (rung === told) return;
    told = rung;
    steps.forEach((el, i) => el.setAttribute("aria-pressed", String(i === rung)));
    const text = `Step ${rung + 1} of ${steps.length}: ${plan.spans[rung]!.rung.title}`;
    $("step").textContent = text;
    canvas.setAttribute("aria-label", `The map of the subway. ${text}`);
  }

  // ----- The input -----
  const middle = (): Point => ({ x: view.width / 2, y: view.height / 2 });
  const place = (e: MouseEvent): Point => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const zoomBy = (factor: number): void => go(zoomAt(target ?? view, factor, middle(), ladder), "button");
  $("in").addEventListener("click", () => zoomBy(1.6));
  $("out").addEventListener("click", () => zoomBy(1 / 1.6));
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    stop();
    const turn = Math.min(300, Math.abs(e.deltaY) * (e.deltaMode === 1 ? 30 : 1)) * (e.ctrlKey ? 0.008 : 0.0016);
    show(zoomAt(view, e.deltaY < 0 ? 1 + turn : 1 / (1 + turn), place(e), ladder), "wheel");
    writeHash();
  }, { passive: false });
  const fingers = new Map<number, Point>();
  let moved = 0;
  canvas.addEventListener("pointerdown", (e) => {
    stop();
    if (fingers.size === 0) moved = 0;
    fingers.set(e.pointerId, place(e));
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    const before = fingers.get(e.pointerId);
    if (before === undefined) return;
    const now = place(e);
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    fingers.set(e.pointerId, now);
    moved += dist(before, now);
    if (other === undefined) return show({ ...view, x: view.x - (now.x - before.x) / view.scale, y: view.y - (now.y - before.y) / view.scale }, "drag");
    // The still finger keeps its place on the map, and the change of the distance gives the zoom.
    show(zoomAt(view, Math.max(1, dist(now, other)) / Math.max(1, dist(before, other)), other, ladder), "pinch");
  });
  const lift = (e: PointerEvent): void => {
    if (!fingers.delete(e.pointerId) || fingers.size > 0) return;
    writeHash();
    if (picking && e.type === "pointerup" && moved < 6) pick(place(e));
  };
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const step = 80 / view.scale;
    const keys: Record<string, () => void> = {
      "+": () => zoomBy(1.6), "=": () => zoomBy(1.6), "-": () => zoomBy(1 / 1.6),
      ArrowLeft: () => go({ x: (target ?? view).x - step }, "key"), ArrowRight: () => go({ x: (target ?? view).x + step }, "key"),
      ArrowUp: () => go({ y: (target ?? view).y - step }, "key"), ArrowDown: () => go({ y: (target ?? view).y + step }, "key"),
      Enter: () => { if (picking) pick(middle()); },
    };
    const run = keys[e.key] ?? (/^[1-9]$/.test(e.key) && steps[Number(e.key) - 1] ? () => go({ scale: rungScale(plan, Number(e.key) - 1) }, "key") : undefined);
    if (run === undefined) return;
    e.preventDefault();
    run();
  });

  const stations = new Map(graph.nodes.filter((n) => n.kind === "station").map((n) => [`${n.name} (${(n.tags ?? []).join(" ")})`, n]));
  $("stations").append(...[...stations.keys()].sort().map((name) => new Option("", name)));
  $("find").addEventListener("submit", (e) => {
    e.preventDefault();
    const field = $<HTMLInputElement>("station");
    const text = field.value.trim().toLowerCase();
    const found = text === "" ? undefined : [...stations].find(([name]) => name.toLowerCase() === text) ?? [...stations].find(([name]) => name.toLowerCase().includes(text));
    field.setCustomValidity(found === undefined ? "No station has this name." : "");
    if (found === undefined) return void field.reportValidity();
    go({ x: found[1].x, y: found[1].y, scale: rungScale(plan, 6) }, "find");
  });
  $("station").addEventListener("input", (e) => (e.target as HTMLInputElement).setCustomValidity(""));

  // ----- The marks -----
  const older = new Map<ZoomMarkKind, ZoomPlan>();
  function useRule(kind?: ZoomMarkKind): void {
    plan = kind === undefined ? map.plan : (older.get(kind) ?? older.set(kind, zoomPlan(graph, ladder, textRoom, zoomMarkControl(kind))).get(kind)!);
    $("older").hidden = kind === undefined;
    if (kind !== undefined) $("older").replaceChildren("This picture has the older rule. ", button("Back to the rule of the page", () => useRule()));
    draw();
  }
  function look(mark: MarkFile, rule?: ZoomMarkKind): void {
    const on = markOnPlane(mark, plane);
    spot = on.at;
    useRule(rule);
    go({ x: on.at.x, y: on.at.y, scale: on.view.scale }, "mark");
    box.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
  }
  async function markItem(mark: MarkFile, ...actions: Node[]): Promise<HTMLElement> {
    const item = make("li");
    try {
      const { now, older: then } = (await call(["subway", "mark"], mark)) as Verdict;
      const verdict = make("p", now.good ? "Good now. " : "Fault now. ", make("span", now.text));
      verdict.className = now.good ? "sub-good" : "sub-bad";
      item.append(make("strong", KIND_TEXT[mark.kind]), make("p", mark.note), verdict, make("p", `With the older rule: ${then.text}`),
        make("div", "", button("Show the place", () => look(mark)), button("Show it with the older rule", () => look(mark, mark.kind)), ...actions));
    } catch (error) {
      fail(item, `The check of the mark "${mark.id}" failed.`, error);
    }
    return item;
  }
  const readOwn = (): MarkFile[] => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]");
      return Array.isArray(stored) ? stored.flatMap((m) => markSchema.safeParse(m).data ?? []) : [];
    } catch (error) {
      log.warn(`This browser has no readable marks: ${error instanceof Error ? error.name : "unknown"}.`);
      return [];
    }
  };
  async function showOwn(marks: readonly MarkFile[]): Promise<void> {
    const items = marks.map((mark) => {
      const text = `${JSON.stringify(mark, null, 2)}\n`;
      const save = make("a", "Save the file");
      save.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      save.download = `${mark.id}.json`;
      const send = make("a", "Send it as an issue");
      send.href = `${ISSUES}?${new URLSearchParams({ title: `Subway map: ${KIND_TEXT[mark.kind]}`, body: `${mark.note}\n\n\`\`\`json\n${text}\`\`\`\n` })}`;
      return markItem(mark, save, send, button("Remove", () => void keep(readOwn().filter((m) => m.id !== mark.id))));
    });
    $("own").replaceChildren(...(await Promise.all(items)));
  }
  function keep(marks: readonly MarkFile[]): Promise<void> {
    try {
      localStorage.setItem(STORE, JSON.stringify(marks));
    } catch (error) {
      fail($("picked"), "This browser did not keep the mark. Save its file.", error);
    }
    return showOwn(marks);
  }

  let node: string | undefined;
  let moment: ZoomView | undefined;
  const kind = $<HTMLSelectElement>("kind");
  kind.append(...ZOOM_MARK_KINDS.map((k) => new Option(KIND_TEXT[k], k)));
  function tellPick(): void {
    const name = node === undefined ? undefined : graph.nodes.find((n) => n.id === node)?.name;
    const lacks = spot !== undefined && node === undefined && NEEDS_NODE.includes(kind.value as ZoomMarkKind);
    $("picked").textContent = moment === undefined ? "No place yet." : lacks ? "No station is near this place. Choose a place on a station." : `The place is set${name === undefined ? "" : ` at ${name}`}.`;
    $<HTMLButtonElement>("save").disabled = moment === undefined || lacks;
  }
  kind.addEventListener("change", tellPick);
  $("pick").addEventListener("click", () => {
    picking = true;
    box.classList.add("sub-picking");
    $("step").textContent = "Click or touch the place that looks wrong.";
    told = -1;
    canvas.focus({ preventScroll: true });
    box.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
  });
  function pick(at: Point): void {
    picking = false;
    box.classList.remove("sub-picking");
    spot = fromScreen(view, at);
    moment = view;
    node = nodeNear(plan, view, at, 40);
    draw();
    tellPick();
    $("mark").scrollIntoView({ block: "start", behavior: calm.matches ? "auto" : "smooth" });
  }
  $("mark-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (moment === undefined || spot === undefined) return;
    const now = new Date().toISOString();
    const chosen = kind.value as ZoomMarkKind;
    // A mark that needs one node keeps the true place of the node. So the check finds a node that the picture moved.
    const true_ = NEEDS_NODE.includes(chosen) ? graph.nodes.find((n) => n.id === node) : undefined;
    const mark = markToFile({ kind: chosen, view: moment, at: true_ ?? spot, ...(true_ === undefined ? {} : { node: true_.id }) }, plane, {
      id: `${chosen}-${now.slice(0, 19).toLowerCase().replaceAll(/[^0-9a-z]/g, "-")}`, made: "person", date: now.slice(0, 10), note: $<HTMLInputElement>("note").value.trim() || KIND_TEXT[chosen],
    });
    $<HTMLInputElement>("note").value = "";
    moment = undefined;
    tellPick();
    void keep([mark, ...readOwn()]);
  });

  // ----- The check of the full zoom -----
  $("play").addEventListener("click", async () => {
    const [lon, lat] = plane.toEarth(view);
    const size = { width: view.width, height: view.height };
    const out = $("checked");
    try {
      const zoom = (await call(["subway", "zoom"], { lon, lat, ...size })) as { frames: number; rungs: string[]; faults: { text: string }[] };
      out.className = zoom.faults.length === 0 ? "sub-good" : "sub-bad";
      out.textContent = `${zoom.frames} frames, ${zoom.rungs.length} steps. ${zoom.faults.length === 0 ? "No fault." : `${zoom.faults.length} faults. ${zoom.faults[0]!.text}`}`;
    } catch (error) {
      return fail(out, "The check of the zoom failed.", error);
    }
    if (calm.matches) return;
    useRule();
    // The film stops at step 1. Then the camera goes back to the view of the person.
    target = view;
    film = zoomViews({ x: view.x, y: view.y, ...size, from: ladder.scales[0], to: ladder.scales[1], steps: 420 }).map((v) => v.scale);
    box.scrollIntoView({ block: "center", behavior: "smooth" });
    ask();
  });

  // ----- The size, the theme and the facts -----
  const fit = (): void => {
    const [width, height] = [Math.max(1, box.clientWidth), Math.max(1, box.clientHeight)];
    canvas.width = Math.round(width * devicePixelRatio);
    canvas.height = Math.round(height * devicePixelRatio);
    view = { ...view, width, height };
    if (target !== undefined) target = { ...target, width, height };
    draw();
  };
  const repaint = (): void => {
    paint = readPaint();
    draw();
  };
  night.addEventListener("change", repaint);
  new MutationObserver(repaint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  // The first view is the center of Manhattan at the step of the hubs. A link chooses another one.
  const home = graph.nodes.find((n) => n.kind === "hub" && n.name.startsWith("Times Sq"))!;
  view = keepView({ ...view, x: home.x, y: home.y, scale: rungScale(plan, 4), ...readHash(location.hash, plane) }, ladder);
  new ResizeObserver(fit).observe(box);
  fit();
  void document.fonts.ready.then(repaint);

  $("credit").textContent = frameAttribution(SUBWAY_FRAME, [
    { title: "Transit data: Metropolitan Transportation Authority", license: "MTA terms, as is", url: "https://www.mta.info/developers/terms-and-conditions" },
    { title: "Shore: United States Census Bureau", license: "public domain" },
  ], { scale: false }).join(" ");
  const facts = (await call(["subway", "facts"], {})) as { counts: Record<string, number>; faults: string[]; sources: { title: string; page: string; terms: string; fetched: string }[] };
  const tile = (name: string, value: number): Node => make("div", "", make("dt", name), make("dd", value.toLocaleString("en-US")));
  const { counts } = facts;
  $("facts").append(tile("subway stations", counts["stations"]!), tile("stations of the Staten Island Railway", counts["railwayStations"]!), tile("lines and their variants", counts["lines"]!), tile("street entrances", counts["entrances"]!));
  if (facts.faults.length > 0) fail($("checked"), `The data has ${facts.faults.length} faults.`, new Error(facts.faults[0]));
  $("sources").append(...facts.sources.map((s) => {
    const [page, terms] = [make("a", s.title), make("a", "terms")];
    page.href = s.page;
    terms.href = s.terms;
    return make("li", "", page, new Text(` (${s.fetched.slice(0, 10)}, `), terms, new Text(")"));
  }));
  await showOwn(readOwn());
  $("tests").replaceChildren(...(await Promise.all(TEST_MARKS.map((m) => markItem(m)))));
}

start().catch((error: unknown) => fail($("step"), "The map did not load.", error));

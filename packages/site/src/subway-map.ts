// The page of the subway map: one canvas, a camera, and the zoom ladder of the package. The page holds no zoom rule.
import { frameAttribution } from "@mark1russell7/cartography";
import { dist, fromScreen, zoomViews, ZOOM_MARK_KINDS, type Point, type ZoomMarkKind, type ZoomPlan, type ZoomView } from "@mark1russell7/highways";
import { errorView } from "@mark1russell7/otel-ts/error-view";
import { tracedFetch } from "@mark1russell7/otel-ts/spans";
import { callerOf } from "@procedures/client/browser";
import { barMetres, keepView, nodeNear, readHash, rungScale, towards, viewHash, zoomAt } from "./subway/camera.ts";
import { beyondText, beyondView, type Beyond } from "./subway/beyond.ts";
import { drawMap, mapScene, type MapPaint } from "./subway/draw.ts";
import type { LandFile, SubwayFile } from "./subway/file.ts";
import land from "./subway/land.json";
import { listOf, markOnPlane, markSchema, markToFile, splitMarks, type MarkFile } from "./subway/mark-file.ts";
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
const fail = (at: HTMLElement, text: string, error: unknown): void => at.replaceChildren(errorView(log.error(text, error), { summary: text }));

async function start(): Promise<void> {
  const reply = await tracedFetch(url);
  if (!reply.ok) throw new Error(`The data file answered with the status ${reply.status}.`);
  const file = (await reply.json()) as SubwayFile;
  const map = subwayMap(file, land as unknown as LandFile);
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
  let picking: "place" | "home" | undefined;

  function readPaint(): MapPaint {
    const css = getComputedStyle(document.documentElement);
    const color = (name: string): string => css.getPropertyValue(name).trim();
    const dark = css.colorScheme === "dark";
    return { dark, water: color("--sub-water"), land: color("--sub-land"), shore: color("--sub-shore"), ink: color("--ink"), muted: color("--muted"), route: color("--sub-route"), halo: color("--sub-land"), mark: color("--hi"), font: getComputedStyle(document.body).fontFamily };
  }

  const signs = new Map(file.lines.map((l) => [l.id, l.base]));
  /** The ways of the panel. A click on a button reads the last one. */
  let ways: readonly Beyond[] = [];
  const wayButtons = (["line", "shore"] as const).map((what) => {
    const arrow = make("i", "\u2191");
    arrow.setAttribute("aria-hidden", "true");
    const text = make("span");
    const el = button("", () => {
      const way = ways.find((w) => w.what === what);
      if (way !== undefined) go({ x: way.at.x, y: way.at.y }, "beyond");
    });
    el.append(arrow, text);
    $("ways").append(el);
    return { what, el, arrow, text };
  });
  /** This function shows the way to the nearest line and to the nearest sea coast. The panel hides when each step of the view shows a line. */
  function tellBeyond(next: readonly Beyond[]): void {
    ways = next;
    $("beyond").hidden = next.length === 0;
    for (const { what, el, arrow, text } of wayButtons) {
      const way = next.find((w) => w.what === what);
      el.hidden = way === undefined;
      if (way === undefined) continue;
      arrow.style.rotate = `${way.degrees}deg`;
      text.textContent = beyondText(way);
    }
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
    tellBeyond(beyondView(frame, map, (line) => signs.get(line) ?? line));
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
    hashTimer = setTimeout(() => {
      history.replaceState(null, "", viewHash(view, plane));
      void tellNames();
    }, 200);
  }
  /** This function gives the names of the view as text, because a screen reader cannot read a canvas. */
  async function tellNames(): Promise<void> {
    const [lon, lat] = plane.toEarth(view);
    try {
      const { names, beyond } = (await call(["subway", "frame"], { lon, lat, scale: view.scale, width: view.width, height: view.height })) as { names: string[]; beyond: unknown[] };
      // The buttons of the panel tell the two ways, so this text only names the panel.
      $("names").textContent = `${beyond.length > 0 ? "The panel gives the way to the nearest line. " : ""}${names.length === 0 ? "No name is in the view." : `Names in the view: ${names.join(", ")}.`}`;
    } catch (error) {
      log.error("The names of the view did not load.", error);
    }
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
    const metres = barMetres(view.scale, 110);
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
    if (picking !== undefined && e.type === "pointerup" && moved < 6) pick(place(e));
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
      Enter: () => { if (picking !== undefined) pick(middle()); },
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
  function useRule(mark?: MarkFile): void {
    plan = mark === undefined ? map.plan : map.older(mark);
    $("older").hidden = mark === undefined;
    if (mark !== undefined) $("older").replaceChildren("This picture has the older rule. ", button("Back to the rule of the page", () => useRule()));
    draw();
  }
  function look(mark: MarkFile, rule?: MarkFile): void {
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
      item.append(make("strong", KIND_TEXT[mark.kind]), make("p", mark.note), verdict, make("p", then.good ? "The older rule does not have this fault here. The repair must name the rule that had it." : `With the older rule: ${then.text}`),
        make("div", "", button("Show the place", () => look(mark)), button("Show it with the older rule", () => look(mark, mark)), ...actions));
    } catch (error) {
      fail(item, `The check of the mark "${mark.id}" failed.`, error);
    }
    return item;
  }
  /** The records of this visit, when the browser refuses its store. */
  let visit: unknown[] | undefined;
  /** This function gives all records of the store. A store that is no list goes to a second key, so a new mark does not erase it. */
  function stored(): unknown[] {
    if (visit !== undefined) return visit;
    try {
      const text = localStorage.getItem(STORE);
      if (text === null) return [];
      const value = listOf(text);
      if (value !== undefined) return value;
      log.warn("This browser has no readable list of marks.");
      localStorage.setItem(`${STORE}-unread`, text);
    } catch (error) {
      visit = [];
      log.warn(`This browser refuses its store: ${error instanceof Error ? error.name : "unknown"}.`);
    }
    return [];
  }
  const readOwn = (): MarkFile[] => splitMarks(stored()).marks;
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
    const others = splitMarks(stored()).others.length;
    if (others > 0) log.warn(`This version cannot read ${others} marks of this browser.`, { "subway.marks.unread": others });
    $("own").replaceChildren(...(await Promise.all(items)), ...(others > 0 ? [make("li", `This version of the page cannot read ${others} of your older marks. They stay in this browser.`)] : []));
  }
  function keep(marks: readonly MarkFile[]): Promise<void> {
    // A record that this version cannot read stays in the store.
    const records = [...marks, ...splitMarks(stored()).others];
    try {
      localStorage.setItem(STORE, JSON.stringify(records));
    } catch (error) {
      visit = records;
      fail($("picked"), "This browser did not keep the mark. Save its file.", error);
    }
    return showOwn(marks);
  }

  /** The place that the person chose for the open form. The marks of the lists do not change it. */
  let chosen: { readonly view: ZoomView; readonly at: Point; readonly node?: string } | undefined;
  /** For a station at the wrong place: the place where it belongs. */
  let belongs: Point | undefined;
  const kind = $<HTMLSelectElement>("kind");
  kind.append(...ZOOM_MARK_KINDS.map((k) => new Option(KIND_TEXT[k], k)));
  const kindNow = (): ZoomMarkKind => kind.value as ZoomMarkKind;
  const smooth = (): ScrollBehavior => (calm.matches ? "auto" : "smooth");
  function tellPick(): void {
    const name = graph.nodes.find((n) => n.id === chosen?.node)?.name;
    const lacksNode = chosen !== undefined && chosen.node === undefined && NEEDS_NODE.includes(kindNow());
    const asksHome = chosen !== undefined && !lacksNode && kindNow() === "wrong-place";
    $("home").hidden = !asksHome;
    $("picked").textContent = chosen === undefined ? "No place yet."
      : lacksNode ? "No station is near this place. Choose a place on a station."
      : asksHome && belongs === undefined ? `The station is ${name}. Now choose the place where it belongs.`
      : `The place is set${name === undefined ? "" : ` at ${name}`}.`;
    $<HTMLButtonElement>("save").disabled = chosen === undefined || lacksNode || (asksHome && belongs === undefined);
  }
  kind.addEventListener("change", tellPick);
  function askPlace(what: "place" | "home", text: string): void {
    useRule();
    picking = what;
    box.classList.add("sub-picking");
    $("step").textContent = text;
    told = -1;
    canvas.focus({ preventScroll: true });
    box.scrollIntoView({ block: "center", behavior: smooth() });
  }
  $("pick").addEventListener("click", () => askPlace("place", "Click or touch the place that looks wrong."));
  $("home").addEventListener("click", () => askPlace("home", "Click or touch the place where the station belongs."));
  function pick(at: Point): void {
    const what = picking;
    picking = undefined;
    box.classList.remove("sub-picking");
    spot = fromScreen(view, at);
    if (what === "home") belongs = spot;
    else {
      const node = nodeNear(plan, view, at, 40);
      chosen = { view, at: spot, ...(node === undefined ? {} : { node }) };
      belongs = undefined;
    }
    draw();
    tellPick();
    $("mark").scrollIntoView({ block: "start", behavior: smooth() });
  }
  $("mark-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (chosen === undefined) return;
    const now = new Date().toISOString();
    const about = kindNow();
    const at = about === "wrong-place" ? belongs : chosen.at;
    if (at === undefined) return;
    const mark = markToFile({ kind: about, view: chosen.view, at, ...(NEEDS_NODE.includes(about) && chosen.node !== undefined ? { node: chosen.node } : {}) }, plane, {
      id: `${about}-${now.slice(0, 19).toLowerCase().replaceAll(/[^0-9a-z]/g, "-")}`, made: "person", date: now.slice(0, 10), note: $<HTMLInputElement>("note").value.trim() || KIND_TEXT[about],
    }, about === "wrong-place" ? graph.nodes.find((n) => n.id === chosen?.node) : undefined);
    $<HTMLInputElement>("note").value = "";
    chosen = undefined;
    belongs = undefined;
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
  void tellNames();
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
  // Each older rule makes a full plan. So the page checks the marks when a person comes near them, one after the other.
  new IntersectionObserver((entries, watch) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    watch.disconnect();
    void (async () => {
      for (const mark of TEST_MARKS) {
        $("tests").append(await markItem(mark));
        await new Promise((next) => setTimeout(next));
      }
    })();
  }, { rootMargin: "200px" }).observe($("tests"));
}

start().catch((error: unknown) => fail($("step"), "The map did not load.", error));

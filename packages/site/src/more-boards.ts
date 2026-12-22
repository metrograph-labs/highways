// More example boards of made-up data, one for each kind of drawing that a host app has: a team chart, a pipeline, a network map, a timeline and a dense grid.
import { mulberry32 } from "@mark1russell7/rigor-generators";
import { Builder, GAP, pick, type Board } from "./board-builder.ts";

/** The departments of the team chart, each with the names of its three teams. */
const DEPARTMENTS: readonly (readonly [string, readonly [string, string, string]])[] = [
  ["Bakery", ["Ovens", "Recipes", "Packing"]],
  ["Shops", ["Openings", "Counters", "Displays"]],
  ["Transport", ["Routes", "Vans", "Night runs"]],
  ["Finance", ["Payroll", "Buying", "Budgets"]],
  ["People", ["Hiring", "Training", "Safety"]],
];

/** The first names of the people of the team chart. Each name is made up, and no person has two cards. */
const PEOPLE = [
  "Ada", "Bo", "Cleo", "Dov", "Esme", "Finn", "Gia", "Hal", "Ines", "Jude", "Kai", "Lena", "Milo", "Nia", "Otis",
  "Pia", "Quin", "Remy", "Suri", "Teo", "Uma", "Vik", "Wren", "Xan", "Yara", "Zeb", "Alma", "Bram", "Cyra", "Dex",
  "Elio", "Faye", "Gus", "Hana", "Ivo", "June", "Kit", "Lark", "Mina", "Nils", "Olive", "Penn", "Rae", "Sol", "Tess",
];

/**
 * This function makes the team chart: one head, 5 departments, 15 teams and 45 people.
 * Most edges are reports, from a card to the cards under it. The other edges join people of different departments who work together.
 * The group of a card is its department.
 */
export function teamsBoard(): Board {
  const rnd = mulberry32(1905);
  const b = new Builder();
  const w = 124;
  const h = 40;
  const width = 3 * w + 2 * GAP;
  const full = DEPARTMENTS.length * width + (DEPARTMENTS.length - 1) * 2 * GAP;
  b.card("head", (full - 180) / 2, 0, 180, 52, { title: "Head office", sub: "5 departments, 45 people", strong: true }, "Head office", "departments");
  const people: string[][] = [];
  let next = 0;
  DEPARTMENTS.forEach(([department, teams], d) => {
    const ox = d * (width + 2 * GAP);
    const lead = b.card(`dept${d}`, ox + (width - 150) / 2, 52 + 2 * GAP, 150, 48, { title: department, sub: "Department", strong: true }, department, "departments");
    b.link("head", lead);
    const own: string[] = [];
    teams.forEach((team, t) => {
      const x = ox + t * (w + GAP);
      const y = 52 + 2 * GAP + 48 + GAP;
      const card = b.card(`team${d}-${t}`, x, y, w, 44, { title: team, sub: "Team" }, department, "teams");
      b.link(lead, card);
      for (let p = 0; p < 3; p++) {
        const id = `person${next}`;
        b.card(id, x, y + 44 + GAP + p * (h + GAP), w, h, { title: PEOPLE[next]!, sub: `${1 + Math.floor(rnd() * 12)} years here` }, department, "people");
        b.link(card, id);
        own.push(id);
        next++;
      }
    });
    people.push(own);
  });
  // Some people work with a person of a department near theirs.
  for (let n = 0; n < 22; ) {
    const d = Math.floor(rnd() * people.length);
    const other = rnd() < 0.7 ? d + 1 : d + 2;
    if (other < people.length && b.link(pick(rnd, people[d]!), pick(rnd, people[other]!))) n++;
  }
  return b.board("teams", "Team chart", "cards", "reports", "dept1");
}

/** The stages of the pipeline, from left to right, each with the names of its steps. */
const STAGES: readonly (readonly [string, readonly string[]])[] = [
  ["Source", ["Till sales", "Web orders", "Weather", "Stock counts", "Delivery logs", "Surveys", "Price lists", "Calendar"]],
  ["Load", ["Hourly load", "Daily load", "File drop", "Stream reader"]],
  ["Clean", ["Drop doubles", "Fix dates", "Map shops", "Map products", "Fill gaps", "Check totals", "Mask names", "Sort by day"]],
  ["Join", ["Sales by shop", "Sales by product", "Stock by day", "Trips by van", "Answers by shop"]],
  ["Model", ["Demand", "Waste", "Van load", "Prices", "Staff need", "Quality"]],
  ["Output", ["Order plan", "Shop report", "Van plan", "Price tags", "Shift plan", "Alerts", "Archive"]],
];

/**
 * This function makes the pipeline: 38 steps in 6 stages, from the sources of data to the outputs.
 * Each step reads one to three steps of the stage before it. Some edges skip a stage. The group and the kind of a step are its stage.
 */
export function pipelineBoard(): Board {
  const rnd = mulberry32(606);
  const b = new Builder();
  const w = 142;
  const h = 44;
  const tallest = Math.max(...STAGES.map(([, steps]) => steps.length));
  const full = tallest * h + (tallest - 1) * GAP;
  const ids: string[][] = STAGES.map(([stage, steps], s) =>
    steps.map((title, i) => {
      const span = steps.length * h + (steps.length - 1) * GAP;
      return b.card(`step${s}-${i}`, s * (w + 3 * GAP), (full - span) / 2 + i * (h + GAP), w, h, { title, sub: `${stage}, ${1 + Math.floor(rnd() * 58)} min`, strong: stage === "Load" }, stage);
    }),
  );
  for (let s = 1; s < ids.length; s++)
    ids[s]!.forEach((id, i) => {
      const before = ids[s - 1]!;
      // The first input is near the row of the step, so the drawing has a direction.
      b.link(before[Math.floor((i * before.length) / ids[s]!.length)]!, id);
      for (let more = Math.floor(rnd() * 3); more > 0; more--) b.link(pick(rnd, before), id);
    });
  // Each step has a reader: a step that no other step reads gets one in the next stage.
  const read = new Set(b.edges.map((e) => e.source.node));
  for (let s = 0; s + 1 < ids.length; s++) for (const id of ids[s]!) if (!read.has(id)) b.link(id, pick(rnd, ids[s + 1]!));
  for (let n = 0; n < 9; ) {
    const s = Math.floor(rnd() * (ids.length - 2));
    if (b.link(pick(rnd, ids[s]!), pick(rnd, ids[s + 2]!))) n++;
  }
  return b.board("pipeline", "Data pipeline", "steps", "flows", "step1-1");
}

/**
 * This function makes the network map: 2 routers of the provider, 2 core routers and 4 sites.
 * Each site has 2 switches, 3 access points and 9 devices.
 * Each switch has a link to the two core routers, and each access point has a link to the two switches of its site. So one broken link cuts no switch and no access point.
 * The group of a card is its site.
 */
export function networkBoard(): Board {
  const rnd = mulberry32(443);
  const b = new Builder();
  const w = 124;
  const h = 42;
  const sites = ["Harbor", "Hill", "Market", "Station"];
  const devices = ["Till", "Printer", "Camera", "Display", "Scanner", "Phone", "Laptop", "Sensor", "Door lock"];
  const width = 3 * w + 2 * GAP;
  const full = 2 * width + 2 * GAP;
  const height = 2 * (44 + GAP) + 3 * (h + GAP) - GAP;
  // The core is between the two rows of sites, so the links to each site have the same length.
  const middle = height + 2 * GAP;
  const core: string[] = [];
  for (let i = 0; i < 2; i++) {
    core.push(b.card(`core${i}`, full / 2 + (i === 0 ? -150 - GAP / 2 : GAP / 2), middle, 150, 52, { title: `Core router ${i + 1}`, sub: `10.0.0.${i + 1}`, strong: true }, "Core", "core"));
  }
  for (let i = 0; i < 2; i++) {
    const id = b.card(`provider${i}`, i === 0 ? GAP : full - 150 - GAP, middle, 150, 52, { title: `Provider ${i === 0 ? "A" : "B"}`, sub: "Line to the internet" }, "Core", "core");
    for (const c of core) b.link(id, c);
  }
  b.link(core[0]!, core[1]!);
  sites.forEach((site, s) => {
    const ox = (s % 2) * (width + 2 * GAP);
    const top = s < 2;
    const oy = top ? 0 : middle + 52 + 2 * GAP;
    // A site over the core has its switches at its lower end, and a site under the core has them at its upper end.
    const y = (from: number, tall: number): number => (top ? oy + height - from - tall : oy + from);
    const switches = [0, 1].map((i) =>
      b.card(`switch${s}-${i}`, ox + (width - 2 * w - GAP) / 2 + i * (w + GAP), y(0, 44), w, 44, { title: `${site} switch ${i + 1}`, sub: `10.${s + 1}.0.${i + 1}` }, site, "switches"),
    );
    for (const id of switches) for (const c of core) b.link(c, id);
    b.link(switches[0]!, switches[1]!);
    for (let a = 0; a < 3; a++) {
      const x = ox + a * (w + GAP);
      const access = b.card(`access${s}-${a}`, x, y(44 + GAP, 44), w, 44, { title: `${site} access ${a + 1}`, sub: `10.${s + 1}.${a + 1}.1` }, site, "access points");
      for (const id of switches) b.link(id, access);
      for (let i = 0; i < 3; i++) {
        const device = b.card(`device${s}-${a}-${i}`, x, y(2 * (44 + GAP) + i * (h + GAP), h), w, h, { title: devices[a * 3 + i]!, sub: `10.${s + 1}.${a + 1}.${10 + Math.floor(rnd() * 200)}` }, site, "devices");
        b.link(access, device);
      }
    }
  });
  return b.board("network", "Network map", "devices", "cables", "core0");
}

/** The lanes of the timeline, each with the names of its tasks in their order. */
const LANES: readonly (readonly [string, readonly string[]])[] = [
  ["Design", ["Sketch", "Colors", "Signs", "Menu", "Window", "Photos", "Review"]],
  ["Build", ["Permits", "Floor", "Walls", "Power", "Water", "Paint", "Final check"]],
  ["Kitchen", ["Oven order", "Layout", "Fit oven", "Test bakes", "Tasting", "Recipe book"]],
  ["Supply", ["Find mills", "Contracts", "First flour", "Shelves", "Stock up", "Backup mill"]],
  ["Staff", ["Job ads", "Interviews", "Offers", "Training", "Shift plan", "Dress rehearsal"]],
  ["Launch", ["Name", "Website", "Leaflets", "Guest list", "Opening day"]],
];

/**
 * This function makes the timeline: 37 tasks in 6 lanes. The place and the width of a card are the start and the length of its task.
 * Each task waits for the task before it in its lane. Some tasks also wait for a task of another lane that ends before they start.
 * The group and the kind of a task are its lane.
 */
export function timelineBoard(): Board {
  const rnd = mulberry32(1224);
  const b = new Builder();
  const week = 44;
  const h = 44;
  const tasks: { readonly id: string; readonly lane: number; readonly x0: number; readonly x1: number }[] = [];
  LANES.forEach(([lane, names], l) => {
    let x = Math.floor(rnd() * 3) * week;
    names.forEach((title, i) => {
      const weeks = 3 + Math.floor(rnd() * 4);
      const last = title === "Opening day";
      // The opening day is after each other task, so its card stands at the end of the chart.
      if (last) x = Math.max(...tasks.map((t) => t.x1)) + 2 * GAP;
      const w = weeks * week;
      const id = b.card(`task${l}-${i}`, x, l * (h + 1.5 * GAP), w, h, { title, sub: `${lane}, ${weeks} weeks`, strong: last }, lane);
      if (i > 0) b.link(`task${l}-${i - 1}`, id);
      tasks.push({ id, lane: l, x0: x, x1: x + w });
      x += w + GAP + Math.floor(rnd() * 3) * week;
    });
  });
  // The opening day waits for the last task of each other lane.
  LANES.slice(0, -1).forEach(([, names], l) => b.link(`task${l}-${names.length - 1}`, tasks.at(-1)!.id));
  for (let n = 0; n < 26; ) {
    const from = pick(rnd, tasks);
    const later = tasks.filter((t) => t.lane !== from.lane && t.x0 >= from.x1 + GAP / 2 && t.x0 < from.x1 + 12 * week);
    if (later.length > 0 && b.link(from.id, pick(rnd, later).id)) n++;
  }
  return b.board("timeline", "Opening timeline", "tasks", "waits", "task1-3");
}

/**
 * This function makes the dense grid: 120 bins of a store room in 10 rows and 12 columns.
 * An edge joins two bins that one order often needs, and the board has 179 such pairs.
 * Most pairs are near. Some cross the whole room. The group and the kind of a bin are its zone, a block of 5 rows and 4 columns.
 */
export function gridBoard(): Board {
  const rnd = mulberry32(120);
  const b = new Builder();
  const goods = ["Flour", "Sugar", "Yeast", "Salt", "Seeds", "Nuts", "Oil", "Jam", "Boxes", "Bags", "Labels", "Trays"];
  const [rows, cols, w, h] = [10, 12, 92, 38];
  const at = (r: number, c: number): string => `bin${r}-${c}`;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const zone = `Zone ${"ABCDEF"[Math.floor(r / 5) * 3 + Math.floor(c / 4)]!}`;
      b.card(at(r, c), c * (w + GAP), r * (h + GAP), w, h, { title: pick(rnd, goods), sub: `${zone.slice(-1)}${r + 1}-${c + 1}` }, zone);
    }
  // Each bin has a pair with the bin on its left or over it, so no bin stands alone.
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (r + c === 0) continue;
      const left = r === 0 || (c > 0 && rnd() < 0.5);
      b.link(at(r, c), left ? at(r, c - 1) : at(r - 1, c));
    }
  for (let n = 0; n < 60; ) {
    const [r, c] = [Math.floor(rnd() * rows), Math.floor(rnd() * cols)];
    const far = rnd() < 0.4;
    const r2 = far ? Math.floor(rnd() * rows) : r + Math.floor(rnd() * 5) - 2;
    const c2 = far ? Math.floor(rnd() * cols) : c + Math.floor(rnd() * 5) - 2;
    if (r2 >= 0 && r2 < rows && c2 >= 0 && c2 < cols && b.link(at(r, c), at(r2, c2))) n++;
  }
  return b.board("grid", "Dense grid", "bins", "pairs", "bin4-5");
}

/** The boards of this file, in the order of the page. */
export const MORE_BOARDS: readonly (() => Board)[] = [teamsBoard, pipelineBoard, networkBoard, timelineBoard, gridBoard];

import { nearestPlace, type Point, type TextWidth, type ZoomGraph, type ZoomNode, type ZoomTrack } from "@mark1russell7/highways";
import { distanceText, wayTo } from "./beyond.ts";
import { ENTRANCE_WORDS, type SubwayEntrance, type SubwayFile, type SubwayStation } from "./file.ts";
import type { SubwayPlane } from "./plane.ts";

/** The names of the boroughs, by the letters of the station table. */
export const BOROUGHS: Readonly<Record<string, string>> = { Bx: "The Bronx", Bk: "Brooklyn", M: "Manhattan", Q: "Queens", SI: "Staten Island" };

/** The base of the rank of each kind. A name of a larger kind comes before each name of a smaller kind. */
const RANK = { system: 1000, borough: 900, hub: 500, station: 100, platform: 10, entrance: 0 } as const;

/**
 * The distance from a station to the marker of each platform, in metres, across the track.
 * The source gives one place for a station and its two platforms, so this distance is a drawing rule and not a fact.
 */
export const PLATFORM_ASIDE = 9;

const middle = (points: readonly Point[]): Point => ({ x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length });
const keyOf = (p: readonly number[]): string => p.join();

/** This function gives each end of a track the borough of its nearest station, by the number of tracks between them. */
function boroughsOfEnds(file: SubwayFile): Map<string, string> {
  const next = new Map<string, string[]>();
  for (const t of file.tracks) {
    const [a, b] = [keyOf(t.path[0]!), keyOf(t.path.at(-1)!)];
    (next.get(a) ?? next.set(a, []).get(a)!).push(b);
    (next.get(b) ?? next.set(b, []).get(b)!).push(a);
  }
  const found = new Map(file.stations.map((s) => [keyOf(s.onTrack ?? s.at), s.borough]));
  const queue = [...found.keys()];
  for (let i = 0; i < queue.length; i++) for (const n of next.get(queue[i]!) ?? []) {
    if (found.has(n)) continue;
    found.set(n, found.get(queue[i]!)!);
    queue.push(n);
  }
  return found;
}

/** This function gives the direction of the track at a station, as a unit vector. */
function directionAt(file: SubwayFile, plane: SubwayPlane): (s: SubwayStation) => Point {
  const at = new Map<string, Point>();
  for (const t of file.tracks) for (const [end, beside] of [[t.path[0]!, t.path[1]!], [t.path.at(-1)!, t.path.at(-2)!]] as const) {
    if (at.has(keyOf(end))) continue;
    const [a, b] = [plane.toPlane(end), plane.toPlane(beside)];
    const l = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2) || 1;
    at.set(keyOf(end), { x: (b.x - a.x) / l, y: (b.y - a.y) / l });
  }
  return (s) => at.get(keyOf(s.onTrack ?? s.at)) ?? { x: 0, y: 1 };
}

/** The distance from a station, in metres, below which an entrance has no direction in its name. */
const AT_STATION = 10;

/**
 * This function gives the name of an entrance: its kind in plain words, and its distance and its direction from its station.
 * The source has no street corner, so the name states only what the source knows.
 */
export function entranceName({ type, entry }: Pick<SubwayEntrance, "type" | "entry">, plane: SubwayPlane, at: Point, station: Point): string {
  const kind = `${ENTRANCE_WORDS[type] ?? "Entrance"}${entry ? "" : " (exit only)"}`;
  const { metres, letters } = wayTo(plane, station, at);
  return metres < AT_STATION ? `${kind} at the station` : `${kind}, ${distanceText(metres)} ${letters}`;
}

/** This function makes the graph of the zoom from the file of the map. It knows the subway, and the zoom rule does not. */
export function subwayGraph(file: SubwayFile, plane: SubwayPlane): ZoomGraph {
  const lineOf = new Map(file.lines.map((l) => [l.id, l]));
  /** A variant shares the lane of its line, for example 6X and 6. Each shuttle has the sign S, and it keeps its own lane. */
  const laneOf = (id: string): string => {
    const { sign, base } = lineOf.get(id)!;
    return sign === base ? id : (file.lines.find((l) => l.sign === base)?.id ?? id);
  };
  const place = new Map(file.stations.map((s) => [s.id, plane.toPlane(s.at)]));
  const ends = boroughsOfEnds(file);
  const direction = directionAt(file, plane);

  const nodes: ZoomNode[] = [{ id: "system", kind: "system", rank: RANK.system, name: "New York City Subway", ...middle([...place.values()]) }];
  for (const [letter, name] of Object.entries(BOROUGHS)) {
    const own = file.stations.filter((s) => s.borough === letter).map((s) => place.get(s.id)!);
    if (own.length > 0) nodes.push({ id: `borough/${letter}`, kind: "borough", rank: RANK.borough + own.length / 1000, name, ...middle(own) });
  }
  const rows = new Map(file.stations.map((s) => [s.id, s]));
  const colorOf = new Map(file.lines.map((l) => [l.base, l.color]));
  // A shuttle sign has more than one line. Each shuttle is a line of its own, and all have one color.
  for (const c of file.complexes) {
    const signs = [...new Set(c.stops.flatMap((id) => rows.get(id)!.signs))];
    const colors = new Set(signs.map((s) => colorOf.get(s)));
    const stations = new Set(c.stops.map((id) => rows.get(id)!.station));
    if (colors.size > 1 || stations.size > 1) nodes.push({ id: `hub/${c.id}`, kind: "hub", rank: RANK.hub + signs.length, name: c.name, tags: signs, ...plane.toPlane(c.at) });
  }
  const seen = new Map<string, SubwayStation[]>();
  for (const s of file.stations) (seen.get(s.station) ?? seen.set(s.station, []).get(s.station)!).push(s);
  for (const [id, levels] of seen) {
    const signs = [...new Set(levels.flatMap((s) => s.signs))];
    nodes.push({ id: `station/${id}`, kind: "station", rank: RANK.station + signs.length, name: levels[0]!.name, tags: signs, group: levels[0]!.complex, ...place.get(levels[0]!.id)! });
  }
  for (const s of file.stations) for (const [side, sign] of [["N", 1], ["S", -1]] as const) {
    const [at, d] = [place.get(s.id)!, direction(s)];
    // The marker of the north direction is on the right side of the way to the north, as the trains go.
    const north = d.y <= 0 ? 1 : -1;
    nodes.push({ id: `platform/${s.id}${side}`, kind: "platform", rank: RANK.platform, name: s.platforms[side], x: at.x - d.y * north * sign * PLATFORM_ASIDE, y: at.y + d.x * north * sign * PLATFORM_ASIDE });
  }
  file.entrances.forEach((e, i) => {
    const at = plane.toPlane(e.at);
    // An entrance of two levels has two stations. Its name uses the nearer one.
    const station = nearestPlace(e.stops.map((id) => ({ points: [place.get(id)!] })), at)?.at ?? at;
    nodes.push({ id: `entrance/${i}`, kind: "entrance", rank: RANK.entrance, name: entranceName(e, plane, at, station), ...at });
  });

  return {
    nodes,
    lines: file.lines.map((l) => ({ id: l.id, groups: { trunk: l.color, line: laneOf(l.id) } })),
    tracks: file.tracks.map((t, i): ZoomTrack => {
      const [a, b] = [ends.get(keyOf(t.path[0]!)), ends.get(keyOf(t.path.at(-1)!))];
      return { id: String(i), points: t.path.map((p) => plane.toPlane(p)), lines: t.lines, ...(a !== undefined && a === b ? { area: a } : {}), ...(t.regular ? {} : { minor: true as const }) };
    }),
  };
}

/** The width of the letters of a sans-serif font, for a text of size 1. The values are a little large, so a text of another font fits too. */
const WIDTHS: readonly (readonly [letters: RegExp, width: number])[] = [
  [/[il.,:;'|!]/, 0.3],
  [/[ Ijtfr/()-]/, 0.38],
  [/[mw%@&]/, 0.92],
  [/[MW]/, 0.95],
  [/[A-Z]/, 0.74],
];

/** This function gives the room of a text in pixels. The page draws each text in this room and makes a wider text narrower. So a font cannot make two labels touch. */
export const textRoom: TextWidth = (text, size) => {
  let sum = 0;
  for (const letter of text) sum += WIDTHS.find(([letters]) => letters.test(letter))?.[1] ?? 0.6;
  return sum * size;
};

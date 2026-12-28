import type { FetchRecord, SubwaySource } from "./sources.ts";
import { lonLat, SUBWAY_FORMAT, type LonLat, type SubwayCounts, type SubwayEntrance, type SubwayFile, type SubwayLine, type SubwayStation, type SubwayTrack } from "./file.ts";

/** A row of a source table: the text of each field by the name of its column. */
export type SourceRow = Readonly<Record<string, string | undefined>>;

/** The tables that the build reads. The four `gtfs` tables are files of the feed, and the other three are datasets. */
export interface SubwayTables {
  readonly routes: readonly SourceRow[];
  readonly trips: readonly SourceRow[];
  readonly shapes: readonly SourceRow[];
  readonly stopTimes: readonly SourceRow[];
  readonly stations: readonly SourceRow[];
  readonly complexes: readonly SourceRow[];
  readonly entrances: readonly SourceRow[];
}

/** The number of rows that a source has for each kind of record. The build counts them before it makes a record. */
function countsOf(tables: SubwayTables): SubwayCounts {
  const railway = (row: SourceRow): boolean => field(row, "division") === "SIR";
  const distinct = (rows: readonly SourceRow[], name: string): number => new Set(rows.map((r) => field(r, name))).size;
  return {
    stations: distinct(tables.stations.filter((r) => !railway(r)), "station_id"),
    railwayStations: distinct(tables.stations.filter(railway), "station_id"),
    stationRows: tables.stations.length,
    complexes: tables.complexes.length,
    entrances: tables.entrances.length,
    lines: tables.routes.length,
    trackPoints: new Set(tables.shapes.map((r) => `${field(r, "shape_pt_lon")},${field(r, "shape_pt_lat")}`)).size,
  };
}

/** This function reads one field, and it throws an error that names the column when the row has no value there. */
function field(row: SourceRow, name: string): string {
  const value = row[name];
  if (value === undefined) throw new Error(`A source row has no column "${name}". Its columns are ${Object.keys(row).join(", ")}.`);
  return value;
}

/** A field with more than one id has a semicolon between them. */
const listOf = (row: SourceRow, name: string): string[] => field(row, name).split(/;\s*/);

const pointOf = (row: SourceRow, lon: string, lat: string): LonLat => lonLat(Number(field(row, lon)), Number(field(row, lat)));

/** The sign on a train that runs a variant of a line, for example "6X", is the sign of the line and an X. */
const baseSign = (sign: string): string => (sign.length > 1 && sign.endsWith("X") ? sign.slice(0, -1) : sign);

function linesOf(routes: readonly SourceRow[]): SubwayLine[] {
  return routes.map((r) => {
    const sign = field(r, "route_short_name");
    return { id: field(r, "route_id"), sign, base: baseSign(sign), name: field(r, "route_long_name"), color: `#${field(r, "route_color").toLowerCase()}`, order: Number(field(r, "route_sort_order")) };
  }).sort((a, b) => a.order - b.order);
}

/** One node of the track network: a point of the feed, with the trips of each line on each segment to a neighbour. */
interface Vertex {
  readonly at: LonLat;
  readonly next: Map<string, Segment>;
}
interface Segment {
  /** The regular weekday trips of each line. */
  readonly regular: Map<string, number>;
  /** All trips of each line. */
  readonly all: Map<string, number>;
}
const keyOf = (p: LonLat): string => `${p[0]},${p[1]}`;
const add = (counts: Map<string, number>, key: string, n: number): void => void counts.set(key, (counts.get(key) ?? 0) + n);

/** The trips of one shape: how many regular weekday trips and how many trips in total use it, by line. */
interface ShapeUse {
  readonly line: string;
  readonly regular: number;
  readonly all: number;
}

/**
 * This function counts the trips on each shape. A weekday trip is regular when each stop of the trip lists the line of
 * the trip in the daytime service of the station table. So a night trip that runs on the tracks of another line is not regular.
 */
function usesOf(tables: SubwayTables, lines: ReadonlyMap<string, SubwayLine>): Map<string, ShapeUse[]> {
  const daytime = new Map(tables.stations.map((r) => [field(r, "gtfs_stop_id"), new Set(field(r, "daytime_routes").split(" "))]));
  const trips = new Map(tables.trips.map((t) => [field(t, "trip_id"), { line: field(t, "route_id"), shape: field(t, "shape_id"), regular: field(t, "service_id") === "Weekday" }]));
  for (const row of tables.stopTimes) {
    const trip = trips.get(field(row, "trip_id"));
    // A stop id is the id of a station and the letter of a direction.
    if (trip?.regular === true && daytime.get(field(row, "stop_id").slice(0, -1))?.has(lines.get(trip.line)!.base) !== true) trip.regular = false;
  }
  const uses = new Map<string, Map<string, { regular: number; all: number }>>();
  for (const t of trips.values()) {
    const byLine = uses.get(t.shape) ?? uses.set(t.shape, new Map()).get(t.shape)!;
    const use = byLine.get(t.line) ?? byLine.set(t.line, { regular: 0, all: 0 }).get(t.line)!;
    use.all++;
    if (t.regular) use.regular++;
  }
  return new Map([...uses].map(([shape, byLine]) => [shape, [...byLine].map(([line, use]) => ({ line, ...use }))]));
}

function networkOf(tables: SubwayTables, uses: ReadonlyMap<string, readonly ShapeUse[]>): Map<string, Vertex> {
  const vertices = new Map<string, Vertex>();
  const vertex = (at: LonLat): Vertex => vertices.get(keyOf(at)) ?? vertices.set(keyOf(at), { at, next: new Map() }).get(keyOf(at))!;
  let shape: string | undefined;
  let last: LonLat | undefined;
  for (const row of tables.shapes) {
    const at = pointOf(row, "shape_pt_lon", "shape_pt_lat");
    const v = vertex(at);
    const id = field(row, "shape_id");
    if (id === shape && last !== undefined && keyOf(last) !== keyOf(at)) {
      const u = vertex(last);
      const segment = u.next.get(keyOf(at)) ?? { regular: new Map<string, number>(), all: new Map<string, number>() };
      u.next.set(keyOf(at), segment);
      v.next.set(keyOf(last), segment);
      for (const use of uses.get(id) ?? []) {
        if (use.regular > 0) add(segment.regular, use.line, use.regular);
        add(segment.all, use.line, use.all);
      }
    }
    shape = id;
    last = at;
  }
  return vertices;
}

/** The lines that a segment shows: its regular lines, or the line with the most trips when it has no regular line. */
function shownLines(segment: Segment, lines: ReadonlyMap<string, SubwayLine>): { readonly regular: boolean; readonly lines: readonly string[] } {
  const byOrder = (a: string, b: string): number => lines.get(a)!.order - lines.get(b)!.order;
  if (segment.regular.size > 0) return { regular: true, lines: [...segment.regular.keys()].sort(byOrder) };
  const most = [...segment.all].sort((a, b) => b[1] - a[1] || byOrder(a[0], b[0]))[0];
  return { regular: false, lines: most === undefined ? [] : [most[0]] };
}

/** This function cuts the network into tracks. A track ends at a station, at a junction, and where its set of lines changes. */
function tracksOf(vertices: ReadonlyMap<string, Vertex>, stops: ReadonlySet<string>, lines: ReadonlyMap<string, SubwayLine>): SubwayTrack[] {
  const shown = new Map<Segment, ReturnType<typeof shownLines>>();
  const show = (s: Segment): ReturnType<typeof shownLines> => shown.get(s) ?? shown.set(s, shownLines(s, lines)).get(s)!;
  const sign = (s: Segment): string => `${show(s).regular} ${show(s).lines.join(" ")}`;
  const isEnd = (key: string): boolean => {
    const next = [...vertices.get(key)!.next.values()];
    return stops.has(key) || next.length !== 2 || sign(next[0]!) !== sign(next[1]!);
  };
  const done = new Set<Segment>();
  const tracks: SubwayTrack[] = [];
  const walk = (from: string, first: string): void => {
    const segment = vertices.get(from)!.next.get(first)!;
    if (done.has(segment)) return;
    done.add(segment);
    const path = [vertices.get(from)!.at];
    let [before, here] = [from, first];
    while (!isEnd(here) && here !== from) {
      path.push(vertices.get(here)!.at);
      const [step, along] = [...vertices.get(here)!.next].find(([key]) => key !== before)!;
      done.add(along);
      [before, here] = [here, step];
    }
    path.push(vertices.get(here)!.at);
    tracks.push({ ...show(segment), path });
  };
  // The second pass finds a loop with no end.
  for (const key of vertices.keys()) if (isEnd(key)) for (const next of vertices.get(key)!.next.keys()) walk(key, next);
  for (const [key, v] of vertices) for (const next of v.next.keys()) walk(key, next);
  return tracks;
}

/** This function gives the point of the network that is nearest to a place. The square of a degree is enough to compare. */
function nearestVertex(vertices: ReadonlyMap<string, Vertex>, at: LonLat): LonLat {
  const own = vertices.get(keyOf(at));
  if (own !== undefined) return own.at;
  // One degree of longitude is 0.76 of one degree of latitude in this city.
  const far = (p: LonLat): number => ((p[0] - at[0]) * 0.76) ** 2 + (p[1] - at[1]) ** 2;
  return [...vertices.values()].reduce((best, v) => (far(v.at) < far(best) ? v.at : best), [...vertices.values()][0]!.at);
}

function stationOf(row: SourceRow, vertices: ReadonlyMap<string, Vertex>): SubwayStation {
  const at = pointOf(row, "gtfs_longitude", "gtfs_latitude");
  const onTrack = nearestVertex(vertices, at);
  return {
    id: field(row, "gtfs_stop_id"),
    station: field(row, "station_id"),
    complex: field(row, "complex_id"),
    name: field(row, "stop_name"),
    borough: field(row, "borough"),
    division: field(row, "division"),
    signs: field(row, "daytime_routes").split(" "),
    structure: field(row, "structure"),
    platforms: { N: field(row, "north_direction_label"), S: field(row, "south_direction_label") },
    at,
    ...(keyOf(onTrack) === keyOf(at) ? {} : { onTrack }),
  };
}

const entranceOf = (row: SourceRow): SubwayEntrance => ({
  stops: listOf(row, "gtfs_stop_id"),
  type: field(row, "entrance_type"),
  entry: field(row, "entry_allowed") === "YES",
  exit: field(row, "exit_allowed") === "YES",
  at: pointOf(row, "entrance_longitude", "entrance_latitude"),
});

/** This function makes the file of the map from the tables of the four sources. It keeps each coordinate as the source gives it. */
export function buildSubway(tables: SubwayTables, sources: readonly SubwaySource[], fetched: readonly FetchRecord[]): SubwayFile {
  const lines = linesOf(tables.routes);
  const byId = new Map(lines.map((l) => [l.id, l]));
  const vertices = networkOf(tables, usesOf(tables, byId));
  const stations = tables.stations.map((r) => stationOf(r, vertices));
  const stops = new Set(stations.map((s) => keyOf(s.onTrack ?? s.at)));
  return {
    format: SUBWAY_FORMAT,
    note: "This file is a part of the open data of the publisher. Each coordinate is as the source gives it. The data comes as it is, with no claim that it is correct, complete or current. The publisher gives this map no license and no approval.",
    sources: sources.map((s) => {
      const record = fetched.find((f) => f.id === s.id);
      if (record === undefined) throw new Error(`The record of the fetch has no entry for "${s.id}".`);
      return { id: s.id, title: s.title, publisher: "Metropolitan Transportation Authority", page: s.page, terms: s.terms, url: record.url, fetched: record.at, modified: record.modified, bytes: record.bytes, sha256: record.sha256 };
    }),
    counts: countsOf(tables),
    lines,
    tracks: tracksOf(vertices, stops, byId),
    stations,
    complexes: tables.complexes.map((r) => ({ id: field(r, "complex_id"), name: field(r, "stop_name"), stops: listOf(r, "gtfs_stop_ids"), at: pointOf(r, "longitude", "latitude") })),
    entrances: tables.entrances.map(entranceOf),
  };
}

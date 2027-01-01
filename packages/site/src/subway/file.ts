/** The name and the version of the format of the committed map file. */
export const SUBWAY_FORMAT = "subway-map/1";

/** A place on the Earth: the longitude and the latitude in degrees, as GeoJSON writes them. */
export type LonLat = readonly [lon: number, lat: number];
/** This function makes a place from two numbers, and it refuses a value that is not a number. */
export function lonLat(lon: number, lat: number): LonLat {
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) throw new Error(`The place ${lon}, ${lat} is not two numbers.`);
  return [lon, lat];
}

/** One source file: where it is, when it was read, and the hash of its bytes. */
export interface SubwaySourceRecord {
  readonly id: string;
  readonly title: string;
  readonly publisher: string;
  /** The page of the data for a person. */
  readonly page: string;
  /** The address of the terms of use. */
  readonly terms: string;
  readonly url: string;
  readonly fetched: string;
  readonly modified: string | null;
  readonly bytes: number;
  readonly sha256: string;
}

/** The counts of the source rows. `checkSubway` compares the records of the file with them. */
export interface SubwayCounts {
  /** The subway stations: the different values of `station_id` with no station of the Staten Island Railway. */
  readonly stations: number;
  readonly railwayStations: number;
  /** The rows of the station table. A station with two levels of track has two rows. */
  readonly stationRows: number;
  readonly complexes: number;
  readonly entrances: number;
  readonly lines: number;
  /** The different points of all line paths. */
  readonly trackPoints: number;
}

/** One line of the feed. */
export interface SubwayLine {
  readonly id: string;
  /** The text on the train. */
  readonly sign: string;
  /** The sign of the line that this line is a variant of, or its own sign. */
  readonly base: string;
  readonly name: string;
  readonly color: string;
  readonly order: number;
}

/** A piece of track between two stations or junctions, with the lines that run on it. */
export interface SubwayTrack {
  /** False: no regular weekday trip uses the track, so it shows the line with the most trips. */
  readonly regular: boolean;
  readonly lines: readonly string[];
  readonly path: readonly LonLat[];
}

/** One row of the station table. */
export interface SubwayStation {
  readonly id: string;
  readonly station: string;
  readonly complex: string;
  readonly name: string;
  readonly borough: string;
  readonly division: string;
  /** The signs of the lines that stop here by day. */
  readonly signs: readonly string[];
  readonly structure: string;
  /** The direction label of each of the two platforms. */
  readonly platforms: { readonly N: string; readonly S: string };
  readonly at: LonLat;
  /** The nearest point of the track. It is absent when the station is a point of the track. */
  readonly onTrack?: LonLat;
}

/** A group of stations with free transfers between them. */
export interface SubwayComplex {
  readonly id: string;
  readonly name: string;
  readonly stops: readonly string[];
  readonly at: LonLat;
}

/** One street entrance. */
export interface SubwayEntrance {
  /** The ids of its stations. A station with two levels of track has two ids. */
  readonly stops: readonly string[];
  readonly type: string;
  readonly entry: boolean;
  readonly exit: boolean;
  readonly at: LonLat;
}

/** The committed file of the subway map. */
export interface SubwayFile {
  readonly format: typeof SUBWAY_FORMAT;
  readonly note: string;
  readonly sources: readonly SubwaySourceRecord[];
  readonly counts: SubwayCounts;
  readonly lines: readonly SubwayLine[];
  readonly tracks: readonly SubwayTrack[];
  readonly stations: readonly SubwayStation[];
  readonly complexes: readonly SubwayComplex[];
  readonly entrances: readonly SubwayEntrance[];
}

/**
 * The plain words for each type of entrance of the source. A person does not know the words of the source, for example "Easement - Street".
 * An easement is a right to use the land of another owner. So such an entrance is in a building or on a lot that is not of the railway.
 */
export const ENTRANCE_WORDS: Readonly<Record<string, string>> = {
  "Easement - Passage": "Passage on private land",
  "Easement - Street": "Entrance on private land",
  Elevator: "Elevator",
  Escalator: "Escalator",
  Overpass: "Overpass",
  Ramp: "Ramp",
  Stair: "Stairs",
  "Stair/Escalator": "Stairs and escalator",
  "Stair/Ramp": "Stairs and ramp",
  "Stair/Ramp/Walkway": "Stairs, ramp and walkway",
  "Station House": "Station house",
  Underpass: "Underpass",
  Walkway: "Walkway",
};

const text = (p: LonLat): string => `${p[0]},${p[1]}`;

/**
 * This function compares the records of the file with the counts of its sources, and the records with each other.
 * It gives one sentence for each fault. An empty list tells that no station, line, track or entrance is lost.
 */
export function checkSubway(file: SubwayFile): string[] {
  const faults: string[] = [];
  const same = (what: string, have: number, want: number): void => {
    if (have !== want) faults.push(`The file has ${have} ${what}, and the source has ${want}.`);
  };
  const railway = file.stations.filter((s) => s.division === "SIR");
  const subway = file.stations.filter((s) => s.division !== "SIR");
  same("subway stations", new Set(subway.map((s) => s.station)).size, file.counts.stations);
  same("railway stations", new Set(railway.map((s) => s.station)).size, file.counts.railwayStations);
  same("rows of stations", file.stations.length, file.counts.stationRows);
  same("complexes", file.complexes.length, file.counts.complexes);
  same("entrances", file.entrances.length, file.counts.entrances);
  same("lines", file.lines.length, file.counts.lines);
  const points = new Set(file.tracks.flatMap((t) => t.path.map(text)));
  same("track points", points.size, file.counts.trackPoints);

  const onTracks = new Set(file.tracks.flatMap((t) => t.lines));
  for (const l of file.lines) if (!onTracks.has(l.id)) faults.push(`The line ${l.id} has no track.`);
  const base = new Map(file.lines.map((l) => [l.id, l.base]));
  const signsAt = new Map<string, Set<string>>();
  for (const t of file.tracks) for (const end of [t.path[0]!, t.path.at(-1)!]) {
    const signs = signsAt.get(text(end)) ?? signsAt.set(text(end), new Set()).get(text(end))!;
    for (const l of t.lines) signs.add(base.get(l) ?? l);
  }
  for (const type of new Set(file.entrances.map((e) => e.type))) if (ENTRANCE_WORDS[type] === undefined) faults.push(`The type of entrance "${type}" has no plain words.`);
  const stops = new Set(file.stations.map((s) => s.id));
  const complexes = new Set(file.complexes.map((c) => c.id));
  for (const s of file.stations) {
    const signs = signsAt.get(text(s.onTrack ?? s.at));
    if (signs === undefined) faults.push(`No track ends at the station ${s.id}, ${s.name}.`);
    else for (const sign of s.signs) if (!signs.has(sign)) faults.push(`The line ${sign} stops at the station ${s.id}, ${s.name}, and no track there has it.`);
    if (!complexes.has(s.complex)) faults.push(`The station ${s.id} names the complex ${s.complex}, and the file does not have it.`);
  }
  for (const c of file.complexes) for (const id of c.stops) if (!stops.has(id)) faults.push(`The complex ${c.id}, ${c.name} names the station ${id}, and the file does not have it.`);
  for (const e of file.entrances) for (const id of e.stops) if (!stops.has(id)) faults.push(`An entrance names the station ${id}, and the file does not have it.`);
  return faults;
}

/** The name and the version of the format of the committed land file. */
export const LAND_FORMAT = "subway-land/1";

/** The land under the map: the five boroughs and the counties around them. */
export interface LandFile {
  readonly format: typeof LAND_FORMAT;
  readonly source: {
    readonly title: string;
    readonly publisher: string;
    readonly page: string;
    /** The package that gives the data. */
    readonly through: string;
    readonly license: string;
    /** The scale of the source is 1 to this number. */
    readonly scale: number;
  };
  readonly areas: readonly {
    /** The county code. */
    readonly id: string;
    readonly name: string;
    /** The borough letter of the station table. A county out of the city has none. */
    readonly borough?: string;
    /** The polygons of the area, each with its rings. */
    readonly rings: readonly (readonly (readonly LonLat[])[])[];
  }[];
  /** The sea coast: the lines between the land and the water. A border between two counties is not one of them, also when the border is a river. */
  readonly shore: readonly (readonly LonLat[])[];
}

import { describe, expect, it } from "vitest";
import { buildSubway, type SubwayTables } from "./build.ts";
import { checkSubway, type SubwayFile } from "./file.ts";
import { SUBWAY_SOURCES } from "./sources.ts";
import json from "./subway.json";

const file = json as unknown as SubwayFile;

describe("the committed file of the subway map", () => {
  it("has each record that its sources have", () => {
    expect(checkSubway(file)).toEqual([]);
  });

  it("states the counts of the sources", () => {
    expect(file.counts).toEqual({ stations: 472, railwayStations: 21, stationRows: 496, complexes: 445, entrances: 2120, lines: 29, trackPoints: 9086 });
  });

  it("names the publisher, the terms, the date and the hash of each source", () => {
    expect(file.sources.map((s) => s.id)).toEqual(SUBWAY_SOURCES.map((s) => s.id));
    for (const s of file.sources) {
      expect(s.publisher).toBe("Metropolitan Transportation Authority");
      expect(s.terms).toMatch(/^https:/);
      expect(s.fetched).toMatch(/^\d{4}-\d\d-\d\dT/);
      expect(s.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("puts each station on the track of its lines, and only the stations that the source puts elsewhere have a second point", () => {
    expect(file.stations.filter((s) => s.onTrack !== undefined).map((s) => s.id).sort()).toEqual(["F18", "Q03", "Q04", "Q05", "S11"]);
  });
});

describe("the check of the counts", () => {
  it("fails for each station that is lost", () => {
    // A station with two rows stays when one row goes, so the check also counts the rows.
    for (const lost of file.stations) expect(checkSubway({ ...file, stations: file.stations.filter((s) => s !== lost) }), lost.name).not.toEqual([]);
  }, 60_000);

  it("names the count when a station is lost", () => {
    expect(checkSubway({ ...file, stations: file.stations.slice(1) })).toContain("The file has 471 subway stations, and the source has 472.");
  });

  it("fails when a line, a track or an entrance is lost", () => {
    expect(checkSubway({ ...file, lines: file.lines.slice(1) })).toContain("The file has 28 lines, and the source has 29.");
    expect(checkSubway({ ...file, entrances: file.entrances.slice(1) })).toContain("The file has 2119 entrances, and the source has 2120.");
    const long = file.tracks.findIndex((t) => t.path.length > 2);
    expect(checkSubway({ ...file, tracks: file.tracks.filter((_, i) => i !== long) }).join(" ")).toMatch(/track points/);
    expect(checkSubway({ ...file, tracks: file.tracks.filter((t) => !t.lines.includes("GS")) })).toContain("The line GS has no track.");
  });
});

describe("the build of the file", () => {
  const station = (id: string, lon: string, routes: string): Record<string, string> => ({ gtfs_stop_id: id, station_id: id, complex_id: id, stop_name: `Stop ${id}`, borough: "M", division: "IRT", daytime_routes: routes, structure: "Subway", north_direction_label: "Up", south_direction_label: "Down", gtfs_longitude: lon, gtfs_latitude: "1" });
  const point = (shape: string, lon: string): Record<string, string> => ({ shape_id: shape, shape_pt_lon: lon, shape_pt_lat: "1" });
  const route = (id: string, order: string): Record<string, string> => ({ route_id: id, route_short_name: id, route_long_name: `Line ${id}`, route_color: "0062CF", route_sort_order: order });
  // Line X stops at all three stations. Line Y runs by day between b and c, and one night trip of it stops at a.
  const tables: SubwayTables = {
    routes: [route("Y", "2"), route("X", "1")],
    trips: [
      { trip_id: "x1", route_id: "X", shape_id: "sx", service_id: "Weekday" },
      { trip_id: "y1", route_id: "Y", shape_id: "sy", service_id: "Weekday" },
      { trip_id: "y2", route_id: "Y", shape_id: "sx", service_id: "Weekday" },
    ],
    shapes: ["1", "2", "3", "4"].map((p) => point("sx", p)).concat(["3", "4"].map((p) => point("sy", p))),
    stopTimes: [["x1", "aN"], ["x1", "bN"], ["x1", "cN"], ["y1", "bN"], ["y1", "cN"], ["y2", "aN"], ["y2", "cN"]].map(([trip, stop]) => ({ trip_id: trip, stop_id: stop })),
    stations: [station("a", "1", "X"), station("b", "3", "X Y"), station("c", "4", "X Y")],
    complexes: ["a", "b", "c"].map((id) => ({ complex_id: id, stop_name: id, gtfs_stop_ids: id, longitude: "1", latitude: "1" })),
    entrances: [{ gtfs_stop_id: "a; b", entrance_type: "Stair", entry_allowed: "YES", exit_allowed: "NO", entrance_longitude: "1", entrance_latitude: "1" }],
  };
  const fetched = SUBWAY_SOURCES.map((s) => ({ id: s.id, url: s.url, at: "2026-01-01T00:00:00Z", modified: null, bytes: 1, sha256: "0" }));
  const built = buildSubway(tables, SUBWAY_SOURCES, fetched);

  it("gives a track the lines that its stations list by day, and not a line of a night trip", () => {
    expect(built.tracks).toEqual([
      { regular: true, lines: ["X"], path: [[1, 1], [2, 1], [3, 1]] },
      { regular: true, lines: ["X", "Y"], path: [[3, 1], [4, 1]] },
    ]);
    expect(checkSubway(built)).toEqual([]);
  });

  it("keeps a track with no regular trip, with the line that uses it most", () => {
    const night = buildSubway({ ...tables, trips: tables.trips.filter((t) => t["trip_id"] !== "x1") }, SUBWAY_SOURCES, fetched);
    expect(night.tracks[0]).toEqual({ regular: false, lines: ["Y"], path: [[1, 1], [2, 1], [3, 1]] });
  });

  it("reads the two stations of one entrance", () => {
    expect(built.entrances[0]).toEqual({ stops: ["a", "b"], type: "Stair", entry: true, exit: false, at: [1, 1] });
  });

  it("refuses a table with no known column and a source with no record", () => {
    expect(() => buildSubway({ ...tables, stations: [{}] }, SUBWAY_SOURCES, fetched)).toThrow(/has no column/);
    expect(() => buildSubway(tables, SUBWAY_SOURCES, [])).toThrow(/no entry for "gtfs"/);
  });
});

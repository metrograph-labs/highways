// This script makes the committed land outline of the subway map from the package `us-atlas`.
// Start from the root: `node packages/site/scripts/subway-land.ts`. It writes `packages/site/src/subway/land.json`.
// It sends no request. The outline is coarse: its source has the scale 1:10,000,000.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { feature, mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { LAND_FORMAT, type LandFile } from "../src/subway/file.ts";

/** The five counties of the city, by the borough letter of the station table. */
const BOROUGHS: Readonly<Record<string, string>> = { "36005": "Bx", "36047": "Bk", "36061": "M", "36081": "Q", "36085": "SI" };
/** The counties around the city that the frame of the map shows. */
const AROUND = ["34003", "34013", "34017", "34023", "34025", "34031", "34039", "36059", "36087", "36119"];

const load = createRequire(import.meta.url);
const { version } = JSON.parse(readFileSync(load.resolve("us-atlas/package.json"), "utf8")) as { version: string };
type Atlas = Topology<{ counties: GeometryCollection<{ name: string }> }>;
const atlas = JSON.parse(readFileSync(load.resolve("us-atlas/counties-10m.json"), "utf8")) as Atlas;
const areas = [...Object.keys(BOROUGHS), ...AROUND].map((id) => {
  const county = atlas.objects.counties.geometries.find((g) => g.id === id);
  if (county === undefined) throw new Error(`The outline package has no county ${id}.`);
  const { geometry } = feature(atlas, county) as { readonly geometry: { readonly type: string; readonly coordinates?: unknown } };
  if (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon") throw new Error(`The county ${id} is not an area.`);
  const rings = (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates) as LandFile["areas"][number]["rings"];
  return { id, name: (county.properties as { name: string }).name, ...(BOROUGHS[id] === undefined ? {} : { borough: BOROUGHS[id] }), rings };
});
// An arc that only one county of the country has is the sea coast. An arc of two counties is a border on the land or in a river.
const own = new Set(areas.map((a) => a.id));
const shore = mesh(atlas, atlas.objects.counties, (a, b) => a === b && own.has(String((a as { readonly id?: string | number }).id))).coordinates as unknown as LandFile["shore"];
const file: LandFile = {
  format: LAND_FORMAT,
  source: {
    title: "Cartographic boundary files 2017, counties",
    publisher: "United States Census Bureau",
    page: "https://www.census.gov/geographies/mapping-files/time-series/geo/carto-boundary-file.html",
    through: `us-atlas ${version}`,
    license: "The data is in the public domain. The package has the ISC license, copyright 2013-2019 Michael Bostock.",
    scale: 10_000_000,
  },
  areas,
  shore,
};
const lines = [`"format": ${JSON.stringify(file.format)}`, `"source": ${JSON.stringify(file.source)}`, `"areas": [\n${areas.map((a) => JSON.stringify(a)).join(",\n")}\n]`, `"shore": [\n${shore.map((s) => JSON.stringify(s)).join(",\n")}\n]`];
writeFileSync(join(import.meta.dirname, "../src/subway/land.json"), `{\n${lines.join(",\n")}\n}\n`);
console.log(`${areas.length} areas, ${shore.length} coast lines.`);

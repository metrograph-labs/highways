/** The open data files of the subway map: where each file comes from, and the terms that apply to it. */
export interface SubwaySource {
  /** The id of the source. The name of the local file starts with it. */
  readonly id: "gtfs" | "stations" | "complexes" | "entrances";
  /** The title that the publisher gives the data. */
  readonly title: string;
  /** The page of the data for a person. */
  readonly page: string;
  /** The address of the file. */
  readonly url: string;
  /** The name of the local file. */
  readonly file: string;
  /** The terms of use of the data. */
  readonly terms: string;
}

const FEED_TERMS = "https://www.mta.info/developers/terms-and-conditions";
const STATE_TERMS = "https://data.ny.gov/download/77gx-ii52/application/pdf";
const dataset = (id: SubwaySource["id"], key: string, title: string, order: string): SubwaySource => ({
  id,
  title,
  page: `https://data.ny.gov/d/${key}`,
  url: `https://data.ny.gov/resource/${key}.json?$limit=50000&$order=${order}`,
  file: `${id}.json`,
  terms: STATE_TERMS,
});

/** The four files. The publisher of each one is the Metropolitan Transportation Authority. */
export const SUBWAY_SOURCES: readonly SubwaySource[] = [
  { id: "gtfs", title: "Regular GTFS of the subway", page: "https://www.mta.info/developers", url: "https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip", file: "gtfs.zip", terms: FEED_TERMS },
  dataset("stations", "39hk-dx4f", "MTA Subway Stations", "gtfs_stop_id"),
  dataset("complexes", "5f5g-n3cz", "MTA Subway Stations and Complexes", "complex_id"),
  dataset("entrances", "i9wp-a4ja", "MTA Subway Entrances and Exits: 2024", "gtfs_stop_id,entrance_latitude,entrance_longitude"),
];

/** The record of one fetch: the address, the time, the size and the hash of the bytes. */
export interface FetchRecord {
  readonly id: SubwaySource["id"];
  readonly url: string;
  readonly at: string;
  readonly modified: string | null;
  readonly bytes: number;
  readonly sha256: string;
}

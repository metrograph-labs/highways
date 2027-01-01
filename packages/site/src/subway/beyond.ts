import { dist, nearestPlace, toScreen, type Point, type ZoomFrame } from "@mark1russell7/highways";
import type { LandFile } from "./file.ts";
import type { SubwayPlane } from "./plane.ts";

const D = Math.SQRT1_2;
/** The eight directions of a compass, clockwise from the north, each with its unit vector. The plane of the map has the north at the top. */
const WINDS = [
  ["N", "north", 0, -1], ["NE", "north-east", D, -D], ["E", "east", 1, 0], ["SE", "south-east", D, D],
  ["S", "south", 0, 1], ["SW", "south-west", -D, D], ["W", "west", -1, 0], ["NW", "north-west", -D, -D],
] as const;

/** The way from one point of the plane to another point. */
export interface Way {
  /** The distance in metres. */
  readonly metres: number;
  /** The angle of the direction from the north, clockwise, in steps of 45 degrees. */
  readonly degrees: number;
  /** The letters of the direction, for example `NE`. */
  readonly letters: string;
  /** The word of the direction, for example `north-east`. */
  readonly word: string;
}

/** This function gives the distance and the direction from one point of the plane to another point. */
export function wayTo(from: Point, to: Point): Way {
  const along = WINDS.map(([, , x, y]) => x * (to.x - from.x) + y * (to.y - from.y));
  const index = along.indexOf(Math.max(...along));
  const [letters, word] = WINDS[index]!;
  return { metres: dist(from, to), degrees: index * 45, letters, word };
}

/** This function writes a distance. A distance of one kilometre or more has one digit after the point. */
export const distanceText = (metres: number): string => (Math.round(metres) < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`);

/** The sea coast as lines in the plane of the map. A river between two counties is a border in the source, so its banks are not here. */
export type Shore = readonly { readonly points: readonly Point[] }[];
/** This function puts the shore of the land file on the plane of the map. */
export const shoreOnPlane = (land: LandFile, plane: SubwayPlane): Shore => land.shore.map((line) => ({ points: line.map((p) => plane.toPlane(p)) }));

/** A thing outside the view, and the way to it from the middle of the view. */
export interface Beyond extends Way {
  readonly what: "line" | "shore";
  /** The nearest point of the thing, in units of the plane. */
  readonly at: Point;
  /** The name of the thing, for example `Lines N Q R W`. */
  readonly name: string;
}

/**
 * This function tells where the nearest line and the nearest sea coast are, for a view with no line.
 * The rule of the zoom finds the line. The list is empty when the view shows a line, and it has no coast when the nearest sea coast is in the view.
 */
export function beyondView(frame: ZoomFrame, shore: Shore, signOf: (line: string) => string): Beyond[] {
  const { view, nearest } = frame;
  const inView = (p: Point): boolean => {
    const at = toScreen(view, p);
    return at.x >= 0 && at.y >= 0 && at.x <= view.width && at.y <= view.height;
  };
  // Two rungs blend near a step. The line can then be in the view, while only one of the two rungs draws it.
  if (nearest === undefined || inView(nearest.at)) return [];
  const signs = [...new Set(nearest.way.lines.map(signOf))];
  const line: Beyond = { what: "line", name: `${signs.length === 1 ? "Line" : "Lines"} ${signs.join(" ")}`, at: nearest.at, ...wayTo(view, nearest.at) };
  const coast = nearestPlace(shore, view);
  return coast === undefined || inView(coast.at) ? [line] : [line, { what: "shore", name: "Sea coast", at: coast.at, ...wayTo(view, coast.at) }];
}

/** This function writes one thing outside the view as a short text. */
export const beyondText = ({ name, metres, word }: Beyond): string => `${name}: ${distanceText(metres)} ${word}`;

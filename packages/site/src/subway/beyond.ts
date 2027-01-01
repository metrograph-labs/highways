import { COMPASS_POINTS, compassPoint, initialBearing, type CompassPoint } from "@mark1russell7/geo";
import { dist, nearestPlace, toScreen, type Point, type ZoomFrame } from "@mark1russell7/highways";
import { formatOnScale, quantity, type Scale } from "@mark1russell7/quantity";
import type { LandFile } from "./file.ts";
import type { SubwayPlane } from "./plane.ts";

/** The word of each direction of the compass. */
const WORDS: Readonly<Record<CompassPoint, string>> = { N: "north", NE: "north-east", E: "east", SE: "south-east", S: "south", SW: "south-west", W: "west", NW: "north-west" };

/** The way from one point of the plane to another point. */
export interface Way {
  /** The distance in metres. */
  readonly metres: number;
  /** The angle of the direction from the north, clockwise, in steps of 45 degrees. */
  readonly degrees: number;
  /** The letters of the direction, for example `NE`. */
  readonly letters: CompassPoint;
  /** The word of the direction, for example `north-east`. */
  readonly word: string;
}

/** This function gives the distance and the direction from one point of the plane to another point. The direction is the bearing on the Earth. */
export function wayTo(plane: SubwayPlane, from: Point, to: Point): Way {
  const [a, b] = [from, to].map((p) => {
    const [lon, lat] = plane.toEarth(p);
    return { lat, lon };
  });
  const letters = compassPoint(initialBearing(a!, b!));
  return { metres: dist(from, to), degrees: COMPASS_POINTS.indexOf(letters) * 45, letters, word: WORDS[letters] };
}

const DISTANCE: Scale = { steps: [{ unit: "m", digits: 0 }, { unit: "km", digits: 1, fixed: true }] };
/** This function writes a distance. A distance of one kilometre or more has one digit after the point. */
export const distanceText = (metres: number): string => formatOnScale(quantity(metres, "m"), DISTANCE);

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
 * This function tells where the nearest line and the nearest sea coast are, for a view with a step that shows no line.
 * The rule of the zoom finds the line, and its place is outside the view. Near a step, two steps blend, and one of them can show a line. The list
 * is empty when each step of the view shows a line. It has no coast when the nearest sea coast is in the view.
 */
export function beyondView(frame: ZoomFrame, { plane, shore }: { readonly plane: SubwayPlane; readonly shore: Shore }, signOf: (line: string) => string): Beyond[] {
  const { view, nearest } = frame;
  const inView = (p: Point): boolean => {
    const at = toScreen(view, p);
    return at.x >= 0 && at.y >= 0 && at.x <= view.width && at.y <= view.height;
  };
  if (nearest === undefined) return [];
  const signs = [...new Set(nearest.way.lines.map(signOf))];
  const line: Beyond = { what: "line", name: `${signs.length === 1 ? "Line" : "Lines"} ${signs.join(" ")}`, at: nearest.at, ...wayTo(plane, view, nearest.at) };
  const coast = nearestPlace(shore, view);
  return coast === undefined || inView(coast.at) ? [line] : [line, { what: "shore", name: "Sea coast", at: coast.at, ...wayTo(plane, view, coast.at) }];
}

/** This function writes one thing outside the view as a short text. */
export const beyondText = ({ name, metres, word }: Beyond): string => `${name}: ${distanceText(metres)} ${word}`;

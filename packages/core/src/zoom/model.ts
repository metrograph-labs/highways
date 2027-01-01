import type { Point } from "../geom.ts";

/** The name and the version of the format of a zoom ladder. */
export const ZOOM_LADDER_FORMAT = "zoom-ladder/1";

/** A place that a map can show: an area, a hub, a stop, a door. */
export interface ZoomNode extends Point {
  /** The id of the node. */
  readonly id: string;
  /** The kind of the node. A rung names the kinds that it shows. */
  readonly kind: string;
  /** The importance of the node. A larger number comes first. */
  readonly rank: number;
  /** The name that a label shows. */
  readonly name: string;
  /** The short texts after the name, for example the lines that stop here. Only a full label shows them. */
  readonly tags?: readonly string[];
  /** The nodes with one `group` and one name share one label. The label stands at one of them. */
  readonly group?: string;
}

/** A line that goes over many tracks, for example a bus line or a cable. */
export interface ZoomLine {
  /** The id of the line. */
  readonly id: string;
  /** The value of each group of the line, for example `{ "trunk": "red" }`. A rung names the group that it draws. */
  readonly groups: Readonly<Record<string, string>>;
}

/** A piece of way between two ends. Two tracks that meet have the same end point. */
export interface ZoomTrack {
  /** The id of the track. */
  readonly id: string;
  /** The points of the track. */
  readonly points: readonly Point[];
  /** The ids of the lines on the track. */
  readonly lines: readonly string[];
  /** The area of the track. A track between two areas has none. */
  readonly area?: string;
  /** This flag marks a track with no line in regular use. Only the last rungs draw it, as a thin stroke. */
  readonly minor?: true;
}

/** The input of a zoom plan: a graph at true places. */
export interface ZoomGraph {
  readonly nodes: readonly ZoomNode[];
  readonly lines: readonly ZoomLine[];
  readonly tracks: readonly ZoomTrack[];
}

/**
 * The rule that a rung uses to draw the tracks.
 *
 * - `area`: each area is one shape, a wide stroke over all its tracks. A track between two areas is a link. With `one`, all tracks are one shape.
 * - `merge`: tracks that go side by side nearer than `tolerance` become one trunk. The trunk is wider when it holds more lines.
 * - `lanes`: each value of the line group `by` gets its own lane on each track.
 */
export type StrokeRule =
  | { readonly rule: "area"; readonly one?: true; readonly width: number; readonly link: number }
  | { readonly rule: "merge"; readonly tolerance: number; readonly width: number; readonly most: number }
  | { readonly rule: "lanes"; readonly by: string; readonly width: number; readonly gap: number; readonly minor?: true };

/** The rule of a rung for one kind of node. All lengths are in pixels. */
export interface NodeRule {
  readonly kind: string;
  /** The least rank that the rung shows. The default is each node. */
  readonly leastRank?: number;
  /** The radius of the marker. With 0, the node has no marker, and its label stands on its center. */
  readonly radius: number;
  /** A `name` label shows the name. A `full` label also shows the tags. */
  readonly label: "none" | "name" | "full";
  /** The size of the text. */
  readonly text: number;
}

/** One step of the zoom. */
export interface ZoomRung {
  readonly id: string;
  /** What a person sees at this step, in a few words. */
  readonly title: string;
  /**
   * The size of the things that this rung shows apart, in units of the plane.
   * The rung starts at the scale where this size has `itemAt` pixels on the screen, as `pickLevel` tells.
   */
  readonly size: number;
  readonly strokes: StrokeRule;
  readonly nodes: readonly NodeRule[];
}

/** A zoom ladder as data: the steps from far to near. */
export interface ZoomLadder {
  readonly format: typeof ZOOM_LADDER_FORMAT;
  /** The width on the screen, in pixels, at which the things of a rung are apart. */
  readonly itemAt: number;
  /** The share of the scale before and after each step in which the two rungs blend. */
  readonly blend: number;
  /** The least scale and the largest scale of the view, in pixels for each unit of the plane. */
  readonly scales: readonly [least: number, largest: number];
  /** The steps, from the largest size to the smallest size. */
  readonly rungs: readonly ZoomRung[];
}

/**
 * The parts of the rule that a test can turn back to an older rule. The defaults are the first values.
 *
 * - `labels`: with `ranges`, each label has one range of scales, and in it the label touches no other label. With `all`, each label
 *   shows in the full range of its rungs. With `unranked`, the ranges do not go by rank. With `each-scale`, each frame places its labels alone.
 * - `blend`: with `share`, two rungs blend, and their shares add up to 1. With `gap`, no rung shows during the change.
 * - `places`: with `true`, each node stands at its place. With `merged`, the nodes of one group stand at their common center.
 * - `beyond`: with `nearest`, a view that lacks a stroke points to the nearest track outside it. With `none`, such a view is empty.
 */
export interface ZoomRules {
  readonly labels: "ranges" | "all" | "unranked" | "each-scale";
  readonly blend: "share" | "gap";
  readonly places: "true" | "merged";
  readonly beyond: "nearest" | "none";
}

/** The rule of each new plan. */
export const ZOOM_RULES: ZoomRules = Object.freeze({ labels: "ranges", blend: "share", places: "true", beyond: "nearest" });

/** This function gives the faults of a ladder. An empty list tells that a plan can use it. */
export function checkZoomLadder(ladder: ZoomLadder): string[] {
  const faults: string[] = [];
  if (ladder.format !== ZOOM_LADDER_FORMAT) faults.push(`The format is "${ladder.format}", and this package reads "${ZOOM_LADDER_FORMAT}".`);
  if (ladder.rungs.length === 0) faults.push("The ladder has no rung.");
  if (!(ladder.itemAt > 0)) faults.push("The value itemAt must be more than 0.");
  if (!(ladder.blend >= 0 && ladder.blend < 1)) faults.push("The value blend must be from 0 to less than 1.");
  if (!(ladder.scales[0] > 0 && ladder.scales[1] > ladder.scales[0])) faults.push("The scales must be more than 0, with the least scale first.");
  ladder.rungs.forEach((r, i) => {
    const before = ladder.rungs[i - 1];
    if (!(r.size > 0) || (before !== undefined && !(r.size < before.size))) faults.push(`The size of the rung "${r.id}" must be more than 0 and less than the size before it.`);
    else if (before !== undefined && before.size * (1 - ladder.blend) <= r.size * (1 + ladder.blend)) faults.push(`The blend of the rung "${r.id}" starts before the blend of the rung "${before.id}" stops.`);
    if (ladder.rungs.findIndex((o) => o.id === r.id) !== i) faults.push(`Two rungs have the id "${r.id}".`);
  });
  return faults;
}

/** One lane of `highwayCurves` for a curve strategy. A strategy draws one lane in each call, and the lanes of a bundle bend as one. */
import type { Point } from "../../geom.ts";
import type { SegmentGraph } from "../../segments.ts";
import type { CurveSegment } from "../model.ts";
import type { CurveSpace } from "../space.ts";
import { highwayCurve, highwayCurves, type HighwayOptions, type LaneCurve } from "./index.ts";

/** The board of the lanes: the segments, the open runs, the lane spacing and the largest width of an open segment. */
interface Lanes {
  readonly graph: SegmentGraph;
  readonly open: ReadonlySet<string>;
  readonly width: number;
  readonly maxWidth?: number;
}

/** The input of one lane: the points of the route, the free space, and the lane on its board when the route is a lane. */
export interface LaneInput {
  readonly points: readonly Point[];
  readonly space?: CurveSpace;
  readonly lane?: { readonly board: Lanes; readonly index: number };
}

/** The curves of the lanes of each board, for the last options and the last free space. */
const laneCurves = new WeakMap<Lanes, { readonly key: string; readonly space: CurveSpace | undefined; readonly curves: LaneCurve[] }>();

/**
 * This function gives the curve of one lane of a board with `highwayCurves` and the options `o`. A route that is no lane gets the curve of `arc`.
 * The lanes of a bundle bend as one. So the function draws all the lanes of the board one time, and keeps them for the next lane.
 */
export function highwayLane(input: LaneInput, o: Omit<HighwayOptions, "maxWidth" | "space">): CurveSegment[] {
  const alone = (): CurveSegment[] => highwayCurve(input.points, { ...(o.radius === undefined ? {} : { radius: o.radius }), ...(input.space ? { space: input.space } : {}) });
  if (!input.lane) return alone();
  const { board, index } = input.lane;
  const key = JSON.stringify([o.radius, o.minRadius, o.jog, o.jogPieces, o.glide?.length, o.glide?.slope, o.optical?.gain, o.optical?.cap, o.river]);
  let hit = laneCurves.get(board);
  if (!hit || hit.key !== key || hit.space !== input.space) {
    const curves = highwayCurves(board.graph, board.open, board.width, {
      ...o,
      ...(board.maxWidth === undefined ? {} : { maxWidth: board.maxWidth }),
      ...(input.space ? { space: input.space } : {}),
    });
    hit = { key, space: input.space, curves };
    laneCurves.set(board, hit);
  }
  const lane = hit.curves[index];
  return lane ? [...lane.segments] : alone();
}

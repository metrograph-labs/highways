import type { Box } from "../geom.ts";
import { zoomFrame, type FrameLabel, type ZoomFrame, type ZoomView } from "./frame.ts";
import type { ZoomPlan } from "./plan.ts";

/** A zoom of one camera as data. It goes from the scale `from` to the scale `to` and back. The point of the camera stays in the middle of the view. */
export interface ZoomPath {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly from: number;
  readonly to: number;
  /** The number of frames of one way. */
  readonly steps: number;
}

/** A fault of a frame. */
export interface ZoomFault {
  readonly kind: "empty" | "labels-overlap" | "rung-missing" | "way-back";
  /** The index of the frame, or -1 for a fault of the full zoom. */
  readonly frame: number;
  readonly scale: number;
  readonly text: string;
}

/** This function gives the views of a zoom and of its way back. Each step multiplies the scale by the same number. */
export function zoomViews(path: ZoomPath): ZoomView[] {
  const { x, y, width, height, from, to, steps } = path;
  // The loop multiplies, so the scales need no power and no logarithm.
  const factor = stepFactor(to / from, steps - 1);
  const scales = [from];
  for (let i = 1; i < steps; i++) scales.push(i === steps - 1 ? to : scales[i - 1]! * factor);
  return [...scales, ...scales.slice(0, -1).reverse()].map((scale) => ({ x, y, width, height, scale }));
}

/** This function gives the number that multiplies to `ratio` in `steps` steps, by halving an interval. The result is the same on each platform. */
function stepFactor(ratio: number, steps: number): number {
  let [low, high] = [1, Math.max(1, ratio)];
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    let value = 1;
    for (let k = 0; k < steps && value <= ratio; k++) value *= middle;
    if (value > ratio) high = middle;
    else low = middle;
  }
  return low;
}

/** This function records a zoom: the frame of each view. */
export function recordZoom(plan: ZoomPlan, path: ZoomPath): ZoomFrame[] {
  return zoomViews(path).map((view) => zoomFrame(plan, view));
}

const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6;

/** This function gives the pairs of labels of a frame that are one over the other. */
export function labelOverlaps(frame: ZoomFrame): (readonly [FrameLabel, FrameLabel])[] {
  const out: (readonly [FrameLabel, FrameLabel])[] = [];
  frame.labels.forEach((a, i) => {
    for (const b of frame.labels.slice(i + 1)) if (overlap(a.box, b.box)) out.push([a, b]);
  });
  return out;
}

/** This function gives the share of a frame that shows a stroke. It is 1 for a full frame and 0 for an empty frame. */
export function strokeShare(frame: ZoomFrame): number {
  return frame.layers.reduce((sum, l) => sum + (l.strokes.length > 0 ? l.share : 0), 0);
}

/** This function gives the share of a frame that tells where the tracks are: by a stroke, or by the nearest track outside the view. A rung that draws nothing tells nothing. */
export function guideShare(frame: ZoomFrame): number {
  return frame.layers.reduce((sum, l) => sum + (l.strokes.length > 0 || l.nearest !== undefined ? l.share : 0), 0);
}

const nameOf = (l: FrameLabel): string => `"${l.label.text}"`;
const signOf = (f: ZoomFrame): string => JSON.stringify([f.rung, f.layers.map((l) => [l.rung, l.share, l.strokes.length, l.markers.map((m) => m.id)]), f.labels.map((l) => [l.label.id, l.box]), f.nearest?.at]);

/**
 * This function examines a recorded zoom from the first rung to the last rung and back. It gives one fault for each frame that breaks a rule:
 *
 * - `empty`: a rung of the frame has no stroke in the view and names no nearest track, or the frame shows no rung.
 * - `labels-overlap`: a label is over another label.
 * - `rung-missing`: the zoom does not show a rung of the ladder.
 * - `way-back`: a frame of the way back is different from the frame of the way in at the same scale.
 */
export function checkZoom(plan: ZoomPlan, frames: readonly ZoomFrame[]): ZoomFault[] {
  const faults: ZoomFault[] = [];
  frames.forEach((frame, i) => {
    const { scale } = frame.view;
    const share = guideShare(frame);
    if (share < 1 - 1e-9) faults.push({ kind: "empty", frame: i, scale, text: `The frame ${i} shows ${Math.round(100 * share)}% of a picture.` });
    const over = labelOverlaps(frame);
    if (over.length > 0) faults.push({ kind: "labels-overlap", frame: i, scale, text: `The frame ${i} has ${over.length} pairs of labels one over the other, for example ${nameOf(over[0]![0])} and ${nameOf(over[0]![1])}.` });
  });
  plan.spans.forEach(({ rung }, i) => {
    if (!frames.some((f) => f.rung === i)) faults.push({ kind: "rung-missing", frame: -1, scale: 0, text: `No frame shows the rung "${rung.id}".` });
  });
  for (let i = 0; i < Math.floor(frames.length / 2); i++) {
    const back = frames.length - 1 - i;
    if (signOf(frames[i]!) !== signOf(frames[back]!)) faults.push({ kind: "way-back", frame: back, scale: frames[back]!.view.scale, text: `The frame ${back} of the way back is different from the frame ${i}.` });
  }
  return faults;
}

import type { Box, Point } from "../geom.ts";
import type { ZoomLabel, ZoomMarker, ZoomPlan, ZoomStroke } from "./plan.ts";

/** A camera: the point of the plane in the middle of the view, the scale, and the size of the view in pixels. The scale is in pixels for each unit. */
export interface ZoomView extends Point {
  readonly scale: number;
  readonly width: number;
  readonly height: number;
}

/** One rung of a frame, with its share of the picture. */
export interface ZoomLayer {
  readonly rung: number;
  /** The share of this rung, from 0 to 1. The shares of a frame add up to 1. */
  readonly share: number;
  /** The strokes that the view shows, in units of the plane. */
  readonly strokes: readonly ZoomStroke[];
  /** The markers that the view shows, in units of the plane. */
  readonly markers: readonly ZoomMarker[];
}

/** A label on the screen. */
export interface FrameLabel {
  readonly label: ZoomLabel;
  /** The box of the label, in pixels from the top left corner of the view. */
  readonly box: Box;
}

/** What a view shows. */
export interface ZoomFrame {
  readonly view: ZoomView;
  /** The index of the rung at this scale. */
  readonly rung: number;
  readonly layers: readonly ZoomLayer[];
  readonly labels: readonly FrameLabel[];
}

/** This function gives the place of a point of the plane in a view, in pixels from the top left corner. */
export function toScreen(view: ZoomView, p: Point): Point {
  return { x: (p.x - view.x) * view.scale + view.width / 2, y: (p.y - view.y) * view.scale + view.height / 2 };
}

/** This function gives the point of the plane at a place of a view. */
export function fromScreen(view: ZoomView, p: Point): Point {
  return { x: (p.x - view.width / 2) / view.scale + view.x, y: (p.y - view.height / 2) / view.scale + view.y };
}

/** This function tells if a part of the line is in the box. */
function lineInBox(points: readonly Point[], x0: number, y0: number, x1: number, y1: number): boolean {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    // This is the clip of Liang and Barsky: the part of the leg from `low` to `high` is in the box.
    let [low, high] = [0, 1];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    for (const [p, q] of [[-dx, a.x - x0], [dx, x1 - a.x], [-dy, a.y - y0], [dy, y1 - a.y]] as const) {
      if (p === 0) {
        if (q < 0) low = 2;
      } else if (p < 0) low = Math.max(low, q / p);
      else high = Math.min(high, q / p);
    }
    if (low <= high) return true;
  }
  return false;
}

/** This function gives the frame of a view: only the strokes, the markers and the labels that the view shows. */
export function zoomFrame(plan: ZoomPlan, view: ZoomView): ZoomFrame {
  const [halfW, halfH] = [view.width / 2 / view.scale, view.height / 2 / view.scale];
  const [x0, y0, x1, y1] = [view.x - halfW, view.y - halfH, view.x + halfW, view.y + halfH];
  const layers = plan.layersAt(view.scale).map(({ rung, share }): ZoomLayer => ({
    rung,
    share,
    strokes: plan.strokes(rung, view.scale).filter((s) => lineInBox(s.points, x0, y0, x1, y1)),
    markers: plan.markers(rung).filter((m) => m.x >= x0 && m.x <= x1 && m.y >= y0 && m.y <= y1),
  }));
  const labels = plan.labels(view.scale).flatMap((label): FrameLabel[] => {
    const at = toScreen(view, label);
    const box = { x: at.x + label.ox, y: at.y + label.oy, w: label.w, h: label.h };
    return box.x < view.width && box.y < view.height && box.x + box.w > 0 && box.y + box.h > 0 ? [{ label, box }] : [];
  });
  return { view, rung: plan.rungAt(view.scale), layers, labels };
}

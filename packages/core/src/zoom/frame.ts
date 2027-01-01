import { segmentHitsRect, type Box, type Point } from "../geom.ts";
import type { ZoomTrack } from "./model.ts";
import type { NearestPlace } from "./nearest.ts";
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
  /** For a rung with no stroke in the view: the nearest place where this rung draws a track. This place is always outside the view. */
  readonly nearest?: NearestPlace<ZoomTrack>;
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
  /**
   * The track that is nearest to the middle of the view. It is there only when a layer of the frame has no stroke in the view. It is the
   * field `nearest` of the rung at this scale, or else of the other layer.
   * A renderer shows its direction and its distance, so a person in an empty place knows where the tracks are.
   */
  readonly nearest?: NearestPlace<ZoomTrack>;
}

/** This function gives the place of a point of the plane in a view, in pixels from the top left corner. */
export function toScreen(view: ZoomView, p: Point): Point {
  return { x: (p.x - view.x) * view.scale + view.width / 2, y: (p.y - view.y) * view.scale + view.height / 2 };
}

/** This function gives the point of the plane at a place of a view. */
export function fromScreen(view: ZoomView, p: Point): Point {
  return { x: (p.x - view.width / 2) / view.scale + view.x, y: (p.y - view.height / 2) / view.scale + view.y };
}

/** This function gives the frame of a view: only the strokes, the markers and the labels that the view shows. A part with its center outside the view stays while its width is in the view. */
export function zoomFrame(plan: ZoomPlan, view: ZoomView): ZoomFrame {
  const [halfW, halfH] = [view.width / 2 / view.scale, view.height / 2 / view.scale];
  const [x0, y0, x1, y1] = [view.x - halfW, view.y - halfH, view.x + halfW, view.y + halfH];
  /** The border of the view, larger by a width in pixels. */
  const grown = (pixels: number) => [x0 - pixels / view.scale, y0 - pixels / view.scale, x1 + pixels / view.scale, y1 + pixels / view.scale] as const;
  const layers = plan.layersAt(view.scale).map(({ rung, share }): ZoomLayer => {
    const strokes = plan.strokes(rung, view.scale).filter((s) => {
      const border = grown(s.width / 2);
      return s.points.some((p, i) => i > 0 && segmentHitsRect(s.points[i - 1]!, p, ...border));
    });
    const nearest = plan.rules.beyond === "nearest" && strokes.length === 0 ? plan.nearestTrack(rung, view.scale, view) : undefined;
    const markers = plan.markers(rung).filter((m) => {
      const [left, top, right, bottom] = grown(m.radius);
      return m.x >= left && m.x <= right && m.y >= top && m.y <= bottom;
    });
    return { rung, share, strokes, markers, ...(nearest === undefined ? {} : { nearest }) };
  });
  const labels = plan.labels(view.scale).flatMap((label): FrameLabel[] => {
    const at = toScreen(view, label);
    const box = { x: at.x + label.ox, y: at.y + label.oy, w: label.w, h: label.h };
    return box.x < view.width && box.y < view.height && box.x + box.w > 0 && box.y + box.h > 0 ? [{ label, box }] : [];
  });
  const rung = plan.rungAt(view.scale);
  const guides = layers.filter((l) => l.nearest !== undefined);
  const nearest = (guides.find((l) => l.rung === rung) ?? guides[0])?.nearest;
  return { view, rung, layers, labels, ...(nearest === undefined ? {} : { nearest }) };
}

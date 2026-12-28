import { toScreen, type Point, type ZoomLadder, type ZoomPlan, type ZoomView } from "@mark1russell7/highways";
import type { SubwayPlane } from "./plane.ts";

/** The largest distance of the camera from the center of the plane, in metres. */
const FAR = 45_000;
const between = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));

/** This function keeps a camera on the map and in the scales of the ladder. */
export const keepView = (view: ZoomView, ladder: ZoomLadder): ZoomView => ({
  ...view,
  x: between(view.x, -FAR, FAR),
  y: between(view.y, -FAR, FAR),
  scale: between(view.scale, ladder.scales[0], ladder.scales[1]),
});

/** This function changes the scale of a camera and keeps one point of the screen at its place. */
export function zoomAt(view: ZoomView, factor: number, at: Point, ladder: ZoomLadder): ZoomView {
  const scale = between(view.scale * factor, ladder.scales[0], ladder.scales[1]);
  const [dx, dy] = [at.x - view.width / 2, at.y - view.height / 2];
  return keepView({ ...view, scale, x: view.x + dx / view.scale - dx / scale, y: view.y + dy / view.scale - dy / scale }, ladder);
}

/** This function gives the camera one step nearer to a target. `share` is the part of the way, from 0 to 1. The steps of the scale are ratios. */
export function towards(view: ZoomView, target: ZoomView, share: number): ZoomView {
  const near = Math.abs(target.scale / view.scale - 1) < 0.004 && Math.abs(target.x - view.x) * view.scale < 0.5 && Math.abs(target.y - view.y) * view.scale < 0.5;
  if (near || share >= 1) return target;
  // A zoom out by a ratio takes as many steps as a zoom in by the same ratio.
  const scale = target.scale > view.scale ? Math.min(target.scale, view.scale * (1 + share)) : Math.max(target.scale, view.scale / (1 + share));
  return { ...view, scale, x: view.x + (target.x - view.x) * share, y: view.y + (target.y - view.y) * share };
}

/** This function gives a good scale to look at a rung: after the blend at its start, and before the blend at its end. */
export function rungScale(plan: ZoomPlan, rung: number): number {
  const { from, to } = plan.spans[rung]!;
  const [low, high] = [Math.max(from, plan.ladder.scales[0]), Math.min(to, plan.ladder.scales[1])];
  return Math.sqrt(low * high);
}

/** This function gives the length of a scale bar in metres. It is the longest length with room that is 1, 2 or 5 times a power of ten. The least length is 1. */
export function barMetres(scale: number, room: number): number {
  let best = 1;
  for (let ten = 1; ten * scale <= room; ten *= 10) for (const factor of [1, 2, 5]) if (factor * ten * scale <= room) best = factor * ten;
  return best;
}

/** This function writes the place and the scale of a camera as the hash of the address. */
export function viewHash(view: ZoomView, plane: SubwayPlane): string {
  const [lon, lat] = plane.toEarth(view);
  return `#at=${lat.toFixed(5)},${lon.toFixed(5)}&scale=${Number(view.scale.toPrecision(4))}`;
}

/** This function reads a hash. A hash with a bad number gives no camera. */
export function readHash(hash: string, plane: SubwayPlane): (Point & { readonly scale: number }) | undefined {
  const query = new URLSearchParams(hash.replace(/^#/, ""));
  const [lat, lon] = (query.get("at") ?? "").split(",").map(Number);
  const scale = Number(query.get("scale"));
  if (lat === undefined || lon === undefined || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) || !(scale > 0)) return undefined;
  return { ...plane.toPlane([lon, lat]), scale };
}

/** This function gives the node with a marker nearest to a point of the screen, in a reach in pixels. */
export function nodeNear(plan: ZoomPlan, view: ZoomView, at: Point, reach: number): string | undefined {
  let best: { readonly id: string; readonly d: number } | undefined;
  for (const m of plan.markers(plan.rungAt(view.scale))) {
    const p = toScreen(view, m);
    const d = (p.x - at.x) ** 2 + (p.y - at.y) ** 2;
    if (d <= reach * reach && (best === undefined || d < best.d)) best = { id: m.id, d };
  }
  return best?.id;
}

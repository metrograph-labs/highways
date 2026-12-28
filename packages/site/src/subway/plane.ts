import { frameView, type Frame, type FrameView } from "@mark1russell7/cartography";
import { azimuthalEquidistant } from "@mark1russell7/geo/projection";
import type { Point } from "@mark1russell7/highways";
import type { LonLat } from "./file.ts";

/** The center of the plane of the map, near the middle of the stations. The distance from this point to each place is exact. */
const CENTER = { lat: 40.72, lon: -73.96 };
/** The width and the height of the plane, in metres. All stations and the land around them are in it. */
const SIDE = 120_000;

/** The frame of the map. At the scale 1 to 1000, one millimetre of the frame is one metre on the ground. */
export const SUBWAY_FRAME: Frame = { projection: azimuthalEquidistant(CENTER), center: CENTER, scale: 1000, widthMm: SIDE, heightMm: SIDE };

/** The two ways between the Earth and the plane of the map. The plane has metres, its origin is the center, and its y axis points down. */
export interface SubwayPlane {
  readonly view: FrameView;
  toPlane(p: LonLat): Point;
  toEarth(p: Point): LonLat;
}

/** This function makes the plane of the map. The projection comes from the geography package, and the frame from the map package. */
export function subwayPlane(): SubwayPlane {
  const view = frameView(SUBWAY_FRAME);
  return {
    view,
    toPlane([lon, lat]) {
      const p = view.toPaper({ lat, lon });
      return { x: p.x - SIDE / 2, y: p.y - SIDE / 2 };
    },
    toEarth(p) {
      const at = view.fromPaper({ x: p.x + SIDE / 2, y: p.y + SIDE / 2 });
      return [at.lon, at.lat];
    },
  };
}

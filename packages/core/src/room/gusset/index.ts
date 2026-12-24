/**
 * The room strategy `gusset` (WILD-021): a gap opens only near the place that needs the width. The shift of the other boxes fades with the distance along the gap.
 */
import type { OptionSchema } from "../../strategies/options.ts";
import { other, type Axis } from "../ways.ts";
import type { Boxed, Gap, RoomLink } from "../index.ts";
import { fitBudget, highOf, lowOf, moveRoom, pushApart, type AxisRoom, type FacingPair, type MoveOptions } from "../moves.ts";

/** The shape of the fade of the room strategy `gusset`. With `t` the distance over the radius, `quadratic` is `(1 - t)²` and `linear` is `1 - t`. */
export type GussetFade = "quadratic" | "linear";

/** The fades of the room strategy `gusset`. */
export const GUSSET_FADES: readonly GussetFade[] = ["quadratic", "linear"];

/** The options of the room strategy `gusset`. */
export interface GussetOptions extends MoveOptions {
  /** The distance along the gap where the shift becomes 0, in mean longer sides of the boxes. The default is 3. */
  readonly radius?: number;
  /** The shape of the fade. The default is `quadratic`. */
  readonly fade?: GussetFade;
}

/** The default options of the room strategy `gusset`. */
export const GUSSET_DEFAULTS: Readonly<Required<Pick<GussetOptions, "area" | "radius" | "fade">>> = Object.freeze({ area: 1.25, radius: 3, fade: "quadratic" });

/** The declarations of the own options of the room strategy `gusset` (WILD-021). The other options are the options of `routes`. */
export const GUSSET_OWN_SCHEMA: OptionSchema<Required<Pick<GussetOptions, "area" | "radius" | "fade">>> = {
  area: { type: "number", min: 1, max: 2, step: 0.05, marks: [1.1, 1.25, 1.5], default: 1.25, describe: "The largest area of the board after the strategy, as a share of its area before." },
  radius: { type: "number", min: 0, max: 20, step: 0.5, marks: [0, 3, 10], default: 3, describe: "The distance along the gap where the shift becomes 0, in mean longer sides of the boxes." },
  fade: { type: "enum", values: GUSSET_FADES, default: "quadratic", describe: "The shape of the fade of the shift along the gap." },
};

/** This function gives the share of the shift at a distance from the place of need. It is 1 at the place and 0 from the radius on. */
export function gussetShare(distance: number, radius: number, fade: GussetFade): number {
  if (distance <= 0) return 1;
  if (radius <= 0 || distance >= radius) return 0;
  const t = 1 - distance / radius;
  return fade === "linear" ? t : t * t;
}

/**
 * This function gives the moves of the boxes on one axis. Each pair whose lanes do not fit is a place of need, on the line where its second box starts.
 * Each box at or after that line moves by the missing width times the fade of its distance from the place. At one line, a box takes its largest move.
 * Then `pushApart` keeps each pair at its need, so the fade of one place does not close the room of another place.
 */
function gussetMoves(room: AxisRoom, pairs: readonly FacingPair[], radius: number, fade: GussetFade): number[] {
  const { axis, boxes, snap } = room;
  const across: Axis = other(axis);
  const lines: { at: number; places: { miss: number; from: number; to: number }[] }[] = [];
  // The pairs have the order of the start of the second box.
  for (const p of pairs) {
    if (p.lanes === 0 || p.need <= p.have) continue;
    const at = lowOf(boxes[p.b]!, axis);
    const last = lines[lines.length - 1];
    const place = { miss: p.need - p.have, from: p.from, to: p.to };
    if (last && at - last.at <= snap) last.places.push(place);
    else lines.push({ at, places: [place] });
  }
  const moves = boxes.map((box) => {
    const [start, from, to] = [lowOf(box, axis), lowOf(box, across), highOf(box, across)];
    let sum = 0;
    for (const line of lines) {
      if (line.at > start + snap) break;
      sum += line.places.reduce((most, p) => Math.max(most, p.miss * gussetShare(Math.max(p.from - to, from - p.to, 0), radius, fade)), 0);
    }
    return sum;
  });
  return pushApart(moves, pairs.map((p) => ({ a: p.a, b: p.b, least: p.lanes > 0 ? Math.max(0, p.need - p.have) : 0 })));
}

/**
 * This function gives the gaps of the room strategy `gusset`. Each gap has the moves of its own boxes (`Gap.moves`), so a full column or row does not move for one place.
 * No move is negative, and no box goes nearer to a box that it faces.
 */
export function gussetRoom(items: readonly Boxed[], links: readonly RoomLink[], options: GussetOptions = {}): Gap[] {
  const { radius = GUSSET_DEFAULTS.radius, fade = GUSSET_DEFAULTS.fade, ...move } = options;
  const side = items.reduce((s, i) => s + Math.max(i.box.w, i.box.h), 0) / Math.max(1, items.length);
  return moveRoom(items, links, move, (room, gutter) => fitBudget(room, gutter, (pairs) => gussetMoves(room, pairs, radius * side, fade)));
}

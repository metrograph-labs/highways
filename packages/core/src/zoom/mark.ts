import { dist, type Point } from "../geom.ts";
import { toScreen, zoomFrame, type ZoomView } from "./frame.ts";
import { guideShare, labelOverlaps } from "./record.ts";
import { ZOOM_RULES, type ZoomRules } from "./model.ts";
import type { ZoomPlan } from "./plan.ts";

/** What a person can say about a moment and a place of a zoom. */
export type ZoomMarkKind = "labels-overlap" | "empty" | "name-missing" | "name-flickers" | "wrong-place";

/** For each kind of mark, the older rule that has this fault. */
export const ZOOM_MARK_CONTROLS: Readonly<Record<ZoomMarkKind, Partial<ZoomRules>>> = Object.freeze({
  "labels-overlap": { labels: "all" },
  empty: { blend: "gap", beyond: "none" },
  "name-missing": { labels: "unranked" },
  "name-flickers": { labels: "each-scale" },
  "wrong-place": { places: "merged" },
});

/** The kinds of marks. */
export const ZOOM_MARK_KINDS: readonly ZoomMarkKind[] = Object.freeze(Object.keys(ZOOM_MARK_CONTROLS) as ZoomMarkKind[]);

/** A mark: the moment and the place of a zoom that looked wrong. It is a test case, because the check of the mark tells if the fault is there. */
export interface ZoomMark {
  readonly kind: ZoomMarkKind;
  /** The camera at that moment. */
  readonly view: ZoomView;
  /** The place that looked wrong, in units of the plane. For the kind `wrong-place`, it is the place where the node belongs. */
  readonly at: Point;
  /** The id of the node that the mark is about. The kinds `name-missing`, `name-flickers` and `wrong-place` need it. */
  readonly node?: string;
}

/** The answer of the check of a mark. */
export interface ZoomMarkVerdict {
  /** This value is true when the view does not have the fault. */
  readonly good: boolean;
  /** What the check found, as one sentence. */
  readonly text: string;
}

/** The distance on the screen, in pixels, in which a fault belongs to the place of a mark. */
export const ZOOM_MARK_REACH = 60;
/** A node is at its place when it is nearer than this distance, in pixels. A person points with a finger, so the distance is the radius of a marker. */
const PLACE_REACH = 6;
/** The check of `name-flickers` looks at this number of larger scales, up to twice the scale of the mark. It stops at the next rung, because a rung can name other nodes. */
const FLICKER_STEPS = 24;

/** This function examines the view of a mark with a plan, and it tells if the fault of the mark is there. */
export function checkZoomMark(plan: ZoomPlan, mark: ZoomMark): ZoomMarkVerdict {
  const frame = zoomFrame(plan, mark.view);
  const at = toScreen(mark.view, mark.at);
  if (mark.kind === "empty") {
    const share = guideShare(frame);
    return share > 1 - 1e-9 ? { good: true, text: frame.nearest === undefined ? "The view shows a full picture." : "A part of the view has no track, and the view points to the nearest one." } : { good: false, text: `The view shows ${Math.round(100 * share)}% of a picture.` };
  }
  if (mark.kind === "labels-overlap") {
    const near = labelOverlaps(frame).filter((pair) => pair.some(({ box }) => dist(at, { x: Math.min(Math.max(at.x, box.x), box.x + box.w), y: Math.min(Math.max(at.y, box.y), box.y + box.h) }) <= ZOOM_MARK_REACH));
    return near.length === 0 ? { good: true, text: "No label near the mark is over another label." } : { good: false, text: `The label "${near[0]![0].label.text}" is over the label "${near[0]![1].label.text}".` };
  }
  const node = plan.nodes.find((n) => n.id === mark.node);
  if (node === undefined) return { good: false, text: `The graph has no node "${mark.node ?? ""}".` };
  if (mark.kind === "wrong-place") {
    const far = dist(at, toScreen(mark.view, node));
    return far <= PLACE_REACH ? { good: true, text: `"${node.name}" is at its place.` } : { good: false, text: `"${node.name}" is ${Math.round(far)} pixels from its place.` };
  }
  // The nodes of one group with one name share a label, so the name can stand at another node of the group.
  const named = (scale: number): string | undefined => {
    const label = plan.labels(scale).find((l) => l.node === node.id || (l.kind === node.kind && l.text === node.name && node.group !== undefined && plan.nodes.some((n) => n.id === l.node && n.group === node.group)));
    return label === undefined ? undefined : `${label.anchor} ${label.ox} ${label.oy} ${label.size} ${label.tags.join(" ")}`;
  };
  const now = named(mark.view.scale);
  if (now === undefined) return { good: false, text: `The name "${node.name}" does not show.` };
  if (mark.kind === "name-missing") return { good: true, text: `The name "${node.name}" shows.` };
  const rung = plan.rungAt(mark.view.scale);
  for (let i = 1; i <= FLICKER_STEPS; i++) {
    const scale = mark.view.scale * (1 + i / FLICKER_STEPS);
    // A new rung can show the name with another text size, so the check stays in the rung of the mark.
    if (plan.rungAt(scale) !== rung) break;
    const then = named(scale);
    if (then !== now) return { good: false, text: `The name "${node.name}" ${then === undefined ? "goes away" : "moves to another side"} while the view zooms in.` };
  }
  return { good: true, text: `The name "${node.name}" stays while the view zooms in, up to the next step.` };
}

/** This function gives the rules that turn the rule of a mark back to its older rule. */
export const zoomMarkControl = (kind: ZoomMarkKind): ZoomRules => ({ ...ZOOM_RULES, ...ZOOM_MARK_CONTROLS[kind] });

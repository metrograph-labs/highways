import type { Point } from "../geom.ts";
import { detailWidth } from "../levels/detail/index.ts";
import type { Route } from "../model.ts";
import { morphShare } from "../morph.ts";
import { pickLevel } from "../pick.ts";
import { laneRoutes, orderLanes, runKey, type Segment, type SegmentGraph } from "../segments.ts";
import { labelRanges, labelsAtScale, type LabelInput, type LabelObstacle, type PlacedZoomLabel } from "./labels.ts";
import { trunksOf } from "./merge.ts";
import { nearestPlace, type NearestPlace } from "./nearest.ts";
import { checkZoomLadder, ZOOM_RULES, type NodeRule, type ZoomGraph, type ZoomLadder, type ZoomNode, type ZoomRules, type ZoomRung, type ZoomTrack } from "./model.ts";
import { trailsOf } from "./trails.ts";

/** One stroke of a rung: a line to draw with one color and one width. */
export interface ZoomStroke {
  /** What the stroke shows: the area, `link`, `trunk`, or the value of the line group. */
  readonly key: string;
  readonly points: readonly Point[];
  /** The width in pixels. */
  readonly width: number;
  /** The number of lines that the stroke stands for. */
  readonly count: number;
  /** This flag marks a track with no line in regular use. */
  readonly minor?: true;
}

/** One marker of a frame. The place is in units of the plane, and the radius is in pixels. */
export interface ZoomMarker extends Point {
  readonly id: string;
  readonly kind: string;
  readonly radius: number;
}

/** One label of a plan, with its text and its range of scales. */
export interface ZoomLabel extends PlacedZoomLabel {
  /** The node that the label names. */
  readonly node: string;
  readonly kind: string;
  readonly text: string;
  readonly tags: readonly string[];
  /** The size of the text in pixels. */
  readonly size: number;
}

/** The scales of a rung: the rung shows from `from` to `to`. */
export interface RungSpan {
  readonly rung: ZoomRung;
  readonly from: number;
  readonly to: number;
}

/** The function that gives the width of a text, in pixels, for a size of the text. */
export type TextWidth = (text: string, size: number) => number;

/** A plan: the strokes, the markers and the labels of a graph at each scale. A renderer draws them. */
export interface ZoomPlan {
  readonly ladder: ZoomLadder;
  readonly rules: ZoomRules;
  readonly spans: readonly RungSpan[];
  /** The nodes at the places that the rules give them. */
  readonly nodes: readonly ZoomNode[];
  /** This method gives the index of the rung at a scale. */
  rungAt(scale: number): number;
  /** This method gives the rungs that a scale shows, each with its share of the picture. */
  layersAt(scale: number): readonly { readonly rung: number; readonly share: number }[];
  /** This method gives the strokes of a rung at a scale. The geometry of two scales is different only when the rung has lanes. */
  strokes(rung: number, scale: number): readonly ZoomStroke[];
  /**
   * This method gives the nearest place of the strokes of a rung at a scale, with the track that the rung draws there. A stroke can be beside
   * its track, so the place is a point of the stroke. A rung with no stroke gives no place.
   */
  nearestTrack(rung: number, scale: number, from: Point): NearestPlace<ZoomTrack> | undefined;
  /** This method gives the markers of a rung. */
  markers(rung: number): readonly ZoomMarker[];
  /** This method gives the labels that a scale shows. They depend on the scale only, so a move of the camera changes no label. */
  labels(scale: number): readonly ZoomLabel[];
}

/** The height of a line of text, for a text of size 1. */
export const LABEL_LINE = 1.25;
/** The width of one tag, for a text of size 1. A tag with two or more letters is wider by the width of its text. */
const TAG_PAD = 0.5;
const TAG_GAP = 0.2;

/** This function gives the width of a tag with its two sides, in pixels. */
export const tagWidth = (tag: string, size: number, width: TextWidth): number => width(tag, size) + TAG_PAD * size;

/** This function gives the width of a label: its text, and then its tags. */
export function labelWidth(text: string, tags: readonly string[], size: number, width: TextWidth): number {
  return tags.reduce((sum, t) => sum + TAG_GAP * size + tagWidth(t, size, width), width(text, size));
}

/** The lanes of one rung as segments and paths, so `laneRoutes` can open them at each scale. */
interface LaneGraph {
  readonly graph: SegmentGraph;
  readonly keys: readonly string[];
  readonly open: ReadonlySet<string>;
}

function laneGraph(tracks: readonly ZoomTrack[], keysOf: ReadonlyMap<string, readonly string[]>): LaneGraph {
  const byKey = new Map<string, number[]>();
  tracks.forEach((t, i) => {
    for (const key of keysOf.get(t.id)!) (byKey.get(key) ?? byKey.set(key, []).get(key)!).push(i);
  });
  const keys: string[] = [];
  const routes: Route[] = [];
  const refs: { readonly track: number; readonly reverse: boolean }[][] = [];
  const onTrack = tracks.map((): Route[] => []);
  for (const [key, list] of [...byKey].sort((a, b) => (a[0] < b[0] ? -1 : 1))) for (const trail of trailsOf(list.map((i) => tracks[i]!.points))) {
    const route: Route = { edge: String(routes.length), points: trail.points };
    routes.push(route);
    keys.push(key);
    refs.push(trail.refs.map((r) => ({ track: list[r.track]!, reverse: r.reverse })));
    for (const r of trail.refs) onTrack[list[r.track]!]!.push(route);
  }
  const segments = tracks.map((t, i): Segment => {
    const edges = onTrack[i]!.length > 1 ? orderLanes(t.points, onTrack[i]!, "bundle") : onTrack[i]!.map((r) => r.edge);
    return { id: String(i), points: t.points, edges, count: edges.length };
  });
  const paths = routes.map((r, i) => ({ edge: r.edge, segments: refs[i]!.map((ref) => ({ segment: String(ref.track), reverse: ref.reverse, lane: segments[ref.track]!.edges.indexOf(r.edge) })) }));
  return { graph: { segments, paths }, keys, open: new Set(segments.filter((s) => s.count > 1).map((s) => runKey(s.edges))) };
}

const joined = (tracks: readonly ZoomTrack[]): readonly (readonly Point[])[] => trailsOf(tracks.map((t) => t.points)).map((t) => t.points);

/** This function makes the strokes of one rung. The result is a function of the scale. */
function strokesOf(graph: ZoomGraph, rung: ZoomRung, from: number): (scale: number) => readonly ZoomStroke[] {
  const rule = rung.strokes;
  if (rule.rule === "area") {
    const areas = new Map<string | undefined, ZoomTrack[]>();
    for (const t of graph.tracks) {
      const area = rule.one === true ? "" : t.area;
      (areas.get(area) ?? areas.set(area, []).get(area)!).push(t);
    }
    const lines = (tracks: readonly ZoomTrack[]): number => new Set(tracks.flatMap((t) => t.lines)).size;
    // The links come first, so the shapes of the areas cover their ends.
    const strokes = [...areas].sort((a, b) => Number(a[0] !== undefined) - Number(b[0] !== undefined)).flatMap(([area, tracks]) =>
      joined(tracks).map((points): ZoomStroke => ({ key: area ?? "link", points, width: area === undefined ? rule.link : rule.width, count: lines(tracks) })),
    );
    return () => strokes;
  }
  if (rule.rule === "merge") {
    const strokes = trunksOf(graph.tracks, rule.tolerance / from).map((t): ZoomStroke => ({ key: "trunk", points: t.points, width: Math.min(rule.most, detailWidth(t.lines.length, { w0: rule.width, widthScale: "log" })), count: t.lines.length }));
    return () => strokes;
  }
  const groupOf = new Map(graph.lines.map((l) => [l.id, l.groups[rule.by] ?? l.id]));
  const keysOf = new Map(graph.tracks.map((t) => [t.id, [...new Set(t.lines.map((l) => groupOf.get(l) ?? l))]]));
  const lanes = laneGraph(graph.tracks.filter((t) => t.minor !== true), keysOf);
  const minor = rule.minor === true ? graph.tracks.filter((t) => t.minor === true).map((t): ZoomStroke => ({ key: keysOf.get(t.id)![0] ?? "", points: t.points, width: rule.width / 2, count: 1, minor: true })) : [];
  let last: { readonly scale: number; readonly strokes: readonly ZoomStroke[] } | undefined;
  return (scale) => {
    if (last?.scale !== scale) last = { scale, strokes: [...minor, ...laneRoutes(lanes.graph, lanes.open, rule.gap / scale, Infinity, 0).map((r, i): ZoomStroke => ({ key: lanes.keys[i]!, points: r.points, width: rule.width, count: 1 }))] };
    return last.strokes;
  };
}

/** This function gives the tracks that a rung draws. */
function tracksOn(graph: ZoomGraph, { strokes }: ZoomRung): readonly ZoomTrack[] {
  return strokes.rule === "lanes" && strokes.minor !== true ? graph.tracks.filter((t) => t.minor !== true) : graph.tracks;
}

/** This function puts the nodes of one group at their common center. It is the older rule, and it moves the nodes from their true places. */
function mergedPlaces(nodes: readonly ZoomNode[]): ZoomNode[] {
  const groups = new Map<string, ZoomNode[]>();
  const key = (n: ZoomNode): string => `${n.kind} ${n.group ?? n.id}`;
  for (const n of nodes) (groups.get(key(n)) ?? groups.set(key(n), []).get(key(n))!).push(n);
  return nodes.map((n) => {
    const all = groups.get(key(n))!;
    return { ...n, x: all.reduce((s, o) => s + o.x, 0) / all.length, y: all.reduce((s, o) => s + o.y, 0) / all.length };
  });
}

const shows = (rule: NodeRule, node: ZoomNode): boolean => rule.kind === node.kind && node.rank >= (rule.leastRank ?? -Infinity);

/** The label of a group of nodes over the rungs that show it in the same way. */
interface LabelPlan extends LabelInput {
  readonly rank: number;
  readonly nodes: readonly ZoomNode[];
  readonly rule: NodeRule;
  readonly tags: readonly string[];
}

/** This function gives one label for each name and each stretch of rungs that shows it with one text and one size. */
function labelPlans(nodes: readonly ZoomNode[], spans: readonly RungSpan[], width: TextWidth): LabelPlan[] {
  const names = new Map<string, ZoomNode[]>();
  for (const n of nodes) {
    const key = `${n.kind} ${n.group === undefined ? n.id : `${n.group} ${n.name}`}`;
    (names.get(key) ?? names.set(key, []).get(key)!).push(n);
  }
  const plans: LabelPlan[] = [];
  for (const [key, all] of names) {
    let open: { rule: NodeRule; level: number; nodes: ZoomNode[]; first: number; last: number; radius: number } | undefined;
    const close = (): void => {
      if (open === undefined) return;
      const { rule, level, first, last, radius } = open;
      const tags = rule.label === "full" ? [...new Set(open.nodes.flatMap((n) => n.tags ?? []))] : [];
      plans.push({
        id: `${key}/${first}`, level, anchors: open.nodes, nodes: open.nodes, rule, tags, rank: Math.max(...open.nodes.map((n) => n.rank)),
        radius: radius === 0 ? 0 : radius + 3, w: labelWidth(all[0]!.name, tags, rule.text, width), h: rule.text * LABEL_LINE, from: spans[first]!.from, to: spans[last]!.to,
      });
      open = undefined;
    };
    spans.forEach(({ rung }, i) => {
      const level = rung.nodes.findIndex((r) => r.label !== "none" && all.some((n) => shows(r, n)));
      const rule = rung.nodes[level];
      const now = rule === undefined ? [] : all.filter((n) => shows(rule, n));
      if (rule === undefined || rule.label !== open?.rule.label || rule.text !== open.rule.text || now.length !== open.nodes.length || (rule.radius === 0) !== (open.radius === 0)) close();
      if (rule === undefined) return;
      if (open === undefined) open = { rule, level, nodes: now, first: i, last: i, radius: rule.radius };
      else [open.last, open.radius] = [i, Math.max(open.radius, rule.radius)];
    });
    close();
  }
  return plans;
}

/** This function gives the markers as obstacles. A marker that is on many rungs has one obstacle for each rung, because its radius can change. */
function obstaclesOf(nodes: readonly ZoomNode[], spans: readonly RungSpan[]): LabelObstacle[] {
  return spans.flatMap(({ rung, from, to }) => rung.nodes.flatMap((r, level) => (r.radius > 0 ? nodes.filter((n) => shows(r, n)).map((n) => ({ x: n.x, y: n.y, level, radius: r.radius, from, to })) : [])));
}

/**
 * This function makes the zoom plan of a graph from a ladder. The ladder is data, so another graph needs another ladder and no other code.
 *
 * The scale alone picks the rung (`pickLevel`), the strokes, the markers and the labels. So a zoom in and the zoom back show the same frames.
 * `rules` turns a part of the rule back to an older rule. A test uses it to show that a check finds the older fault.
 */
export function zoomPlan(graph: ZoomGraph, ladder: ZoomLadder, width: TextWidth, rules: Partial<ZoomRules> = {}): ZoomPlan {
  const faults = checkZoomLadder(ladder);
  if (faults.length > 0) throw new Error(`The zoom ladder has faults. ${faults.join(" ")}`);
  const rule: ZoomRules = { ...ZOOM_RULES, ...rules };
  const { rungs, itemAt, blend, scales } = ladder;
  const sizes = rungs.map((r) => r.size);
  const starts = sizes.map((size, i) => (i === 0 ? scales[0] : itemAt / size));
  const spans = rungs.map((rung, i): RungSpan => ({ rung, from: starts[i]!, to: starts[i + 1] ?? Infinity }));
  const nodes = rule.places === "merged" ? mergedPlaces(graph.nodes) : graph.nodes;
  // The last size of `pickLevel` stands for the nodes alone. A ladder has no such level, so its last size is 0.
  const rungAt = (scale: number): number => pickLevel([...sizes, 0], scale, { itemAt, routesAt: Infinity });
  const strokes = rungs.map((): ((scale: number) => readonly ZoomStroke[]) | undefined => undefined);
  const tracks = rungs.map((): readonly ZoomTrack[] | undefined => undefined);
  const markers = rungs.map((rung) => rung.nodes.flatMap((r) => nodes.filter((n) => r.radius > 0 && shows(r, n)).map((n): ZoomMarker => ({ id: n.id, kind: n.kind, x: n.x, y: n.y, radius: r.radius }))));

  const plans = labelPlans(nodes, spans, width);
  const byId = new Map(plans.map((p) => [p.id, p]));
  const byRank = (a: LabelPlan, b: LabelPlan): number => b.rank - a.rank || (a.id < b.id ? -1 : 1);
  plans.sort(rule.labels === "unranked" ? (a, b) => -byRank(a, b) : byRank);
  const dressed = (p: PlacedZoomLabel): ZoomLabel => {
    const plan = byId.get(p.id)!;
    return { ...p, node: plan.nodes[p.anchor]!.id, kind: plan.rule.kind, text: plan.nodes[p.anchor]!.name, tags: plan.tags, size: plan.rule.text };
  };
  const all = rule.labels === "all";
  const fixed = rule.labels === "each-scale" ? [] : all ? plans.flatMap((p) => labelRanges([p])).map(dressed) : labelRanges(plans, obstaclesOf(nodes, spans)).map(dressed);

  const strokesAt = (rung: number, scale: number): readonly ZoomStroke[] => (strokes[rung] ??= strokesOf(graph, rungs[rung]!, starts[rung]!))(scale);

  return {
    ladder,
    rules: rule,
    spans,
    nodes,
    rungAt,
    layersAt(scale) {
      const rung = rungAt(scale);
      // The nearest step is the start of this rung or the start of the next rung.
      for (const next of [rung, rung + 1]) {
        const start = starts[next];
        if (next === 0 || start === undefined) continue;
        const share = morphShare(scale, start * (1 - blend), start * (1 + blend));
        if (share <= 0 || share >= 1) continue;
        return rule.blend === "gap" ? [] : [{ rung: next - 1, share: 1 - share }, { rung: next, share }];
      }
      return [{ rung, share: 1 }];
    },
    strokes: strokesAt,
    nearestTrack(rung, scale, from) {
      const place = nearestPlace(strokesAt(rung, scale), from);
      const track = place && nearestPlace((tracks[rung] ??= tracksOn(graph, rungs[rung]!)), place.at);
      return place && track && { ...place, way: track.way };
    },
    markers: (rung) => markers[rung]!,
    labels: (scale) => (rule.labels === "each-scale" ? labelsAtScale(plans, scale).map(dressed) : fixed.filter((l) => scale >= l.from && scale < l.to)),
  };
}

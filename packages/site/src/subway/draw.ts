import { geometryPath } from "@mark1russell7/cartography";
import { labelWidth, tagWidth, toScreen, zoomFrame, type FrameLabel, type Point, type StrokeRule, type ZoomFrame, type ZoomLayer, type ZoomPlan, type ZoomView } from "@mark1russell7/highways";
import type { LandFile, SubwayFile } from "./file.ts";
import { textRoom } from "./graph.ts";
import { SUBWAY_FRAME, type SubwayPlane } from "./plane.ts";

/** The colors of a picture. The page reads them from its styles, so they follow the light and the dark theme. */
export interface MapPaint {
  readonly dark: boolean;
  readonly water: string;
  readonly land: string;
  readonly shore: string;
  readonly ink: string;
  readonly muted: string;
  readonly route: string;
  readonly halo: string;
  readonly mark: string;
  readonly font: string;
}

const channels = (hex: string): number[] => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const HEX = /^#[0-9a-f]{6}$/i;

/** This function gives the color of a line for a theme. On a dark map, a line color goes one quarter of the way to white. */
export function lineColor(color: string, dark: boolean): string {
  if (!dark || !HEX.test(color)) return color;
  return `rgb(${channels(color).map((c) => Math.round(c + (255 - c) * 0.25)).join(" ")})`;
}

/** This function gives black or white: the color of a text that is easier to read on a color. */
export function textOn(color: string): string {
  const [r, g, b] = channels(color) as [number, number, number];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#111111" : "#ffffff";
}

/** What the drawing keeps for all frames: the land as a path, and the color of each line. */
export interface MapScene {
  readonly land: Path2D;
  /** The sea coast. */
  readonly shore: Path2D;
  readonly colors: ReadonlyMap<string, string>;
  readonly signs: ReadonlyMap<string, string>;
}

/** This function makes the scene. The path of the land comes from the map package, in the plane of the stations. */
export function mapScene(file: SubwayFile, land: LandFile, plane: SubwayPlane): MapScene {
  const path = land.areas.map((a) => geometryPath(plane.view, { type: "MultiPolygon", coordinates: a.rings } as unknown as Parameters<typeof geometryPath>[1])).join(" ");
  const shore = geometryPath(plane.view, { type: "MultiLineString", coordinates: land.shore } as unknown as Parameters<typeof geometryPath>[1]);
  return { land: new Path2D(path), shore: new Path2D(shore), colors: new Map(file.lines.map((l) => [l.id, l.color])), signs: new Map([...file.lines].reverse().map((l) => [l.sign, l.color])) };
}

/** This function gives the color of a stroke. Only the key of a lane is a line or a color. The key of an area can be the letter of a line, for example `M`. */
export function strokeColor(rule: StrokeRule, key: string, scene: Pick<MapScene, "colors">, paint: Pick<MapPaint, "dark" | "route">): string {
  const color = rule.rule === "lanes" ? (scene.colors.get(key) ?? key) : "";
  return HEX.test(color) ? lineColor(color, paint.dark) : paint.route;
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: ZoomLayer, rule: StrokeRule, view: ZoomView, scene: MapScene, paint: MapPaint): void {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of layer.strokes) {
    ctx.strokeStyle = strokeColor(rule, s.key, scene, paint);
    ctx.lineWidth = s.width;
    ctx.setLineDash(s.minor === true ? [s.width, 2.5 * s.width] : []);
    ctx.beginPath();
    s.points.forEach((p, i) => {
      const at = toScreen(view, p);
      if (i === 0) ctx.moveTo(at.x, at.y);
      else ctx.lineTo(at.x, at.y);
    });
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const m of layer.markers) {
    if (m.radius === 0) continue;
    const at = toScreen(view, m);
    ctx.beginPath();
    if (m.kind === "entrance") ctx.rect(at.x - m.radius * 0.8, at.y - m.radius * 0.8, m.radius * 1.6, m.radius * 1.6);
    else ctx.arc(at.x, at.y, m.radius - 0.75, 0, 7);
    ctx.fillStyle = m.kind === "platform" ? paint.ink : paint.halo;
    ctx.strokeStyle = paint.ink;
    ctx.lineWidth = 1.5;
    ctx.fill();
    ctx.stroke();
  }
}

/** This function draws a label in its box. A text does not leave its room, because the canvas makes a wider text narrower. */
function drawLabel(ctx: CanvasRenderingContext2D, { label, box }: FrameLabel, scene: MapScene, paint: MapPaint): void {
  const { size, tags, text, kind } = label;
  const middle = box.y + box.h / 2;
  const large = kind === "system" || kind === "borough";
  const weight = large || kind === "hub" ? 800 : 600;
  ctx.font = `${weight} ${size}px ${paint.font}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = paint.halo;
  ctx.fillStyle = kind === "platform" || kind === "entrance" ? paint.muted : paint.ink;
  const room = textRoom(text, size);
  // The room is a little wider than the text. The label moves in its box to the side of its marker, so the free part is on the other side.
  const free = Math.max(0, room - ctx.measureText(text).width);
  const left = box.x + (label.ox >= 0 ? 0 : label.ox + label.w <= 0 ? free : free / 2);
  ctx.strokeText(text, left, middle, room);
  ctx.fillText(text, left, middle, room);
  ctx.textAlign = "center";
  ctx.font = `800 ${size * 0.85}px ${paint.font}`;
  tags.forEach((tag, i) => {
    const w = tagWidth(tag, size, textRoom);
    const x = left - free + labelWidth(text, tags.slice(0, i + 1), size, textRoom) - w;
    const color = scene.signs.get(tag) ?? "#555555";
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, box.y + 1, w, box.h - 2, 3);
    ctx.fill();
    ctx.fillStyle = textOn(color);
    ctx.fillText(tag, x + w / 2, middle + 0.5, w);
  });
}

/** An empty canvas of the size of the picture. */
function layerCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const own = document.createElement("canvas");
  own.width = canvas.width;
  own.height = canvas.height;
  return own;
}

/**
 * This function draws layers that share the picture. It adds the layers by their shares, so a stroke that is in each layer keeps its full color.
 * Two layers one over the other are pale: with the shares 0.5 and 0.5, a stroke in the two layers has 0.75 of its color.
 */
export function blendLayers(ctx: CanvasRenderingContext2D, shares: readonly number[], empty: () => HTMLCanvasElement, draw: (on: CanvasRenderingContext2D, index: number) => void): void {
  const sum = empty();
  const all = sum.getContext("2d")!;
  all.globalCompositeOperation = "lighter";
  shares.forEach((share, i) => {
    // Each layer goes to its own canvas first. So two strokes of one layer do not show through each other.
    const own = empty();
    draw(own.getContext("2d")!, i);
    all.globalAlpha = share;
    all.drawImage(own, 0, 0);
  });
  ctx.drawImage(sum, 0, 0);
}

/** This function draws one view and gives its frame. `ratio` is the number of device pixels for each pixel. */
export function drawMap(canvas: HTMLCanvasElement, plan: ZoomPlan, view: ZoomView, scene: MapScene, paint: MapPaint, ratio: number, at?: Point): ZoomFrame {
  const ctx = canvas.getContext("2d")!;
  const frame = zoomFrame(plan, view);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = paint.water;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const k = view.scale * ratio;
  ctx.setTransform(k, 0, 0, k, (view.width / 2) * ratio - (view.x + SUBWAY_FRAME.widthMm / 2) * k, (view.height / 2) * ratio - (view.y + SUBWAY_FRAME.heightMm / 2) * k);
  ctx.fillStyle = paint.land;
  ctx.strokeStyle = paint.shore;
  ctx.lineWidth = 1 / view.scale;
  ctx.fill(scene.land, "evenodd");
  ctx.stroke(scene.land);
  // The sea coast is thicker than a border between two counties.
  ctx.lineWidth = 2.5 / view.scale;
  ctx.stroke(scene.shore);

  const put = (on: CanvasRenderingContext2D, layer: ZoomLayer): void => {
    on.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawLayer(on, layer, plan.spans[layer.rung]!.rung.strokes, view, scene, paint);
  };
  if (frame.layers.every((l) => l.share === 1)) for (const layer of frame.layers) put(ctx, layer);
  else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    blendLayers(ctx, frame.layers.map((l) => l.share), () => layerCanvas(canvas), (on, i) => put(on, frame.layers[i]!));
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  for (const label of frame.labels) drawLabel(ctx, label, scene, paint);
  if (at !== undefined) {
    const p = toScreen(view, at);
    ctx.strokeStyle = paint.mark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, 7);
    ctx.stroke();
  }
  return frame;
}

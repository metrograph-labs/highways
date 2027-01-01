import { checkZoom, checkZoomMark, recordZoom, zoomFrame, type ZoomGraph, type ZoomLadder, type ZoomPlan } from "@mark1russell7/highways";
import { createProcedure, type ProcedureModule } from "@procedures/client/browser";
import { createProcedureTelemetry } from "@procedures/client/observed";
import * as z from "zod";
import { beyondView, type Shore } from "./beyond.ts";
import { checkSubway, type SubwayFile } from "./file.ts";
import { markOnPlane, markSchema, type MarkFile } from "./mark-file.ts";
import type { SubwayPlane } from "./plane.ts";
import { countBeyond, log, SUBWAY_SCOPE } from "./telemetry.ts";

const { observed } = createProcedureTelemetry({
  scope: SUBWAY_SCOPE,
  durationMetric: "subway.call.duration",
  durationDescription: "The duration of each typed call of the map, in seconds.",
  failureEvent: "subway.call.failed",
  failureBody: (method, errorType) => `The call ${method} failed with ${errorType}.`,
});

/** The parts of a loaded map. */
export interface SubwayMap {
  readonly file: SubwayFile;
  readonly plane: SubwayPlane;
  readonly graph: ZoomGraph;
  readonly ladder: ZoomLadder;
  readonly plan: ZoomPlan;
  /** The plan that had the fault of a mark. */
  readonly older: (mark: MarkFile) => ZoomPlan;
  /** The shore in the plane of the map. */
  readonly shore: Shore;
}

const place = { lon: z.number().min(-180).max(180), lat: z.number().min(-90).max(90) };
const size = { width: z.number().positive(), height: z.number().positive() };
const verdict = z.object({ good: z.boolean(), text: z.string() });

/**
 * This function gives the operations of a map as typed calls. Each input and each output is JSON, so the page and the tests use the same calls.
 *
 * - `subway.facts`: the counts of the sources, and the faults of the check of the file.
 * - `subway.frame`: what a view shows: the rung, the strokes and the names. For a view with a step that shows no line, it also gives the way to the nearest line and to the nearest sea coast.
 * - `subway.zoom`: a recorded zoom from the first rung to the last rung and back, with each fault.
 * - `subway.mark`: the verdict on a mark, with the rule of the page and with the older rule.
 */
export function subwayModule(map: SubwayMap): ProcedureModule {
  const { file, plane, plan } = map;
  const signs = new Map(file.lines.map((l) => [l.id, l.base]));
  const signOf = (line: string): string => signs.get(line) ?? line;
  const facts = createProcedure()
    .path(["subway", "facts"])
    .input(z.object({}))
    .output(z.object({ counts: z.record(z.string(), z.number()), faults: z.array(z.string()), sources: z.array(z.object({ title: z.string(), page: z.string(), terms: z.string(), fetched: z.string() })) }))
    .handler(() => observed("subway.facts", () => {
      const faults = checkSubway(file);
      if (faults.length > 0) log.error(`The map file has ${faults.length} faults. ${faults[0]}`);
      return { counts: { ...file.counts }, faults, sources: file.sources.map(({ title, page, terms, fetched }) => ({ title, page, terms, fetched })) };
    }))
    .build();
  const frame = createProcedure()
    .path(["subway", "frame"])
    .input(z.object({ ...place, ...size, scale: z.number().positive() }))
    .output(z.object({ rung: z.string(), title: z.string(), strokes: z.number(), markers: z.number(), names: z.array(z.string()), beyond: z.array(z.object({ what: z.enum(["line", "shore"]), name: z.string(), metres: z.number(), degrees: z.number(), direction: z.string() })) }))
    .handler(({ lon, lat, ...view }) => observed("subway.frame", () => {
      const f = zoomFrame(plan, { ...view, ...plane.toPlane([lon, lat]) });
      const { id, title } = plan.spans[f.rung]!.rung;
      const layer = f.layers.find((l) => l.rung === f.rung);
      const beyond = beyondView(f, map, signOf).map(({ what, name, metres, degrees, word }) => ({ what, name, metres, degrees, direction: word }));
      if (beyond.length > 0) countBeyond(id, beyond[0]!.metres);
      return { rung: id, title, strokes: layer?.strokes.length ?? 0, markers: layer?.markers.length ?? 0, names: f.labels.map((l) => l.label.text), beyond };
    }))
    .build();
  const zoom = createProcedure()
    .path(["subway", "zoom"])
    .input(z.object({ ...place, ...size, steps: z.number().int().min(2).max(2000).default(160) }))
    .output(z.object({ frames: z.number(), rungs: z.array(z.string()), faults: z.array(z.object({ kind: z.string(), frame: z.number(), scale: z.number(), text: z.string() })) }))
    .handler(({ lon, lat, width, height, steps }) => observed("subway.zoom", () => {
      const frames = recordZoom(plan, { ...plane.toPlane([lon, lat]), width, height, steps, from: map.ladder.scales[0], to: map.ladder.scales[1] });
      const faults = checkZoom(plan, frames);
      if (faults.length > 0) log.warn(`A recorded zoom has ${faults.length} faults. ${faults[0]!.text}`, { "subway.faults": faults.length });
      return { frames: frames.length, rungs: [...new Set(frames.map((f) => plan.spans[f.rung]!.rung.id))], faults };
    }))
    .build();
  const mark = createProcedure()
    .path(["subway", "mark"])
    .input(markSchema)
    .output(z.object({ now: verdict, older: verdict }))
    .handler((value) => observed("subway.mark", () => {
      const on = markOnPlane(value, plane);
      const answer = { now: checkZoomMark(plan, on), older: checkZoomMark(map.older(value), on) };
      if (!answer.now.good) log.warn(`The mark "${value.id}" finds its fault. ${answer.now.text}`, { "subway.mark.kind": value.kind });
      return answer;
    }))
    .build();
  return { name: "subway", procedures: [facts, frame, zoom, mark] };
}

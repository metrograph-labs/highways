import { diagnostics } from "@mark1russell7/otel-ts/log";
import { metrics, trace, type Span } from "@opentelemetry/api";

/** The scope of the spans, the metrics and the logs of the map. The program that holds the map chooses the SDK. With no SDK, no record leaves the page. */
export const SUBWAY_SCOPE = "highways-subway";
/** The logger of the map. */
export const log = diagnostics(SUBWAY_SCOPE);
const tracer = () => trace.getTracer(SUBWAY_SCOPE);
const meter = () => metrics.getMeter(SUBWAY_SCOPE);

/** This function records a view with no line: the distance to the nearest line, by the rung of the view. */
export const countBeyond = (rung: string, metres: number): void =>
  meter().createHistogram("subway.beyond.distance", { unit: "m", description: "The distance to the nearest line from a view with a step that shows no line." }).record(metres, { "subway.rung": rung });

/** The camera at one moment of a zoom, as the span tells it. */
export interface ZoomState {
  readonly scale: number;
  /** The id of the rung. */
  readonly rung: string;
}

/** The time without a change of the scale, in milliseconds, after which a zoom stops. */
export const ZOOM_REST_MS = 250;

/**
 * One span for each zoom of a person. The span starts at the first change of the scale, and it ends when the scale rests.
 * It has the scale and the rung of the start and of the end, the number of frames and the slowest frame. Each new rung is an event.
 */
export class ZoomTrace {
  #open: { readonly span: Span; readonly from: ZoomState; last: ZoomState; frames: number; slowest: number; at: number } | undefined;
  readonly #now: () => number;
  constructor(now: () => number = () => performance.now()) {
    this.#now = now;
  }

  /** This method records one frame of a zoom. `ms` is the time to draw the frame. `by` tells what started the zoom, for example `wheel`. */
  frame(before: ZoomState, after: ZoomState, ms: number, by: string): void {
    if (this.#open === undefined) {
      const span = tracer().startSpan("subway.zoom.gesture", { attributes: { "subway.zoom.by": by, "subway.scale.from": before.scale, "subway.rung.from": before.rung } });
      this.#open = { span, from: before, last: before, frames: 0, slowest: 0, at: this.#now() };
    }
    const open = this.#open;
    if (after.rung !== open.last.rung) open.span.addEvent("subway.rung", { "subway.rung.to": after.rung, "subway.scale": after.scale });
    open.last = after;
    open.frames++;
    open.slowest = Math.max(open.slowest, ms);
    open.at = this.#now();
    meter().createHistogram("subway.frame.duration", { unit: "ms", description: "The time to draw one frame of a zoom." }).record(ms, { "subway.rung": after.rung });
  }

  /** This method ends the span when the scale rests. A clock or a frame loop starts it. */
  rest(): void {
    if (this.#open !== undefined && this.#now() - this.#open.at >= ZOOM_REST_MS) this.stop();
  }

  /** This method ends the span of an open zoom with no wait. */
  stop(): void {
    const open = this.#open;
    if (open === undefined) return;
    this.#open = undefined;
    open.span.setAttributes({ "subway.scale.to": open.last.scale, "subway.rung.to": open.last.rung, "subway.zoom.frames": open.frames, "subway.frame.slowest": open.slowest });
    open.span.end();
    meter().createCounter("subway.zooms", { description: "The number of zooms, by the rung at the end." }).add(1, { "subway.rung": open.last.rung });
  }
}

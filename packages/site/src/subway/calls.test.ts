import { zoomPlan } from "@mark1russell7/highways";
import { assertSpansEnded, captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { callerOf } from "@procedures/client/browser";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { LandFile, SubwayFile } from "./file.ts";
import { textRoom } from "./graph.ts";
import land from "./land.json";
import { subwayMap } from "./map.ts";
import sample from "./marks/name-missing-brooklyn-bridge.json";
import { subwayModule } from "./procedures.ts";
import json from "./subway.json";
import { ZoomTrace, ZOOM_REST_MS } from "./telemetry.ts";

const telemetry = captureTelemetry();
const map = subwayMap(json as unknown as SubwayFile, land as unknown as LandFile);
const call = callerOf(subwayModule(map));
const unregister = telemetry.register();
beforeEach(() => telemetry.reset());
afterAll(async () => {
  unregister();
  await telemetry.shutdown();
});

const TIMES_SQ = { lon: -73.986754, lat: 40.75529, width: 390, height: 844 };

describe("the typed calls of the map", () => {
  it("give the counts of the sources and no fault", async () => {
    expect(await call(["subway", "facts"], {})).toMatchObject({ counts: { stations: 472, lines: 29 }, faults: [] });
  });

  it("log an error when the file has lost a station", async () => {
    const lost = callerOf(subwayModule({ ...map, file: { ...map.file, stations: map.file.stations.slice(1) } }));
    expect(((await lost(["subway", "facts"], {})) as { faults: string[] }).faults.length).toBeGreaterThan(0);
    expect((await telemetry.logRecords()).map((l) => l.severityText?.toUpperCase())).toContain("ERROR");
  });

  it("tell what a view shows", async () => {
    const frame = (await call(["subway", "frame"], { ...TIMES_SQ, scale: 0.6 })) as { rung: string; names: string[] };
    expect(frame.rung).toBe("lines");
    expect(frame.names).toContain("Times Sq-42 St");
  });

  it("tell the way to the nearest line and to the nearest shore from a view with no line, and record the distance", async () => {
    const frame = (await call(["subway", "frame"], { lon: -73.9654, lat: 40.7829, width: 390, height: 844, scale: 5 })) as { strokes: number; beyond: { what: string; metres: number }[] };
    expect(frame.strokes).toBe(0);
    expect(frame.beyond.map((b) => b.what)).toEqual(["line", "shore"]);
    expect((await telemetry.metricPoints()).map((p) => p.name)).toContain("subway.beyond.distance");
    expect(await call(["subway", "frame"], { ...TIMES_SQ, scale: 5 })).toMatchObject({ beyond: [] });
  });

  it("record a zoom over all nine steps with no fault", async () => {
    const zoom = (await call(["subway", "zoom"], { ...TIMES_SQ, steps: 40 })) as { frames: number; rungs: string[]; faults: unknown[] };
    expect(zoom).toMatchObject({ frames: 79, faults: [] });
    expect(zoom.rungs).toHaveLength(9);
  });

  it("log a warning when a recorded zoom has a fault", async () => {
    const old = callerOf(subwayModule({ ...map, plan: zoomPlan(map.graph, map.ladder, textRoom, { labels: "all" }) }));
    const zoom = (await old(["subway", "zoom"], { ...TIMES_SQ, steps: 20 })) as { faults: { kind: string }[] };
    expect(zoom.faults.map((f) => f.kind)).toContain("labels-overlap");
    expect((await telemetry.logRecords()).some((l) => String(l.body).includes("faults"))).toBe(true);
  });

  it("judge a mark with the rule of the page and with the older rule", async () => {
    expect(await call(["subway", "mark"], sample)).toMatchObject({ now: { good: true }, older: { good: false } });
  });

  it("refuse a place that is not on the Earth", async () => {
    await expect(call(["subway", "frame"], { ...TIMES_SQ, lat: 99, scale: 1 })).rejects.toThrow();
  });

  it("make a span and a duration for each call", async () => {
    await call(["subway", "facts"], {});
    expect((await telemetry.spans()).map((s) => s.name).join(" ")).toBe("subway.facts");
    expect((await telemetry.metricPoints()).map((p) => p.name)).toContain("subway.call.duration");
  });
});

describe("the span of a zoom", () => {
  it("has the two ends, the steps between them and the slowest frame", async () => {
    let now = 0;
    const zooms = new ZoomTrace(() => now);
    zooms.frame({ scale: 0.1, rung: "hubs" }, { scale: 0.15, rung: "hubs" }, 4, "wheel");
    now += ZOOM_REST_MS - 1;
    zooms.rest();
    expect(await telemetry.spans()).toHaveLength(0);
    zooms.frame({ scale: 0.15, rung: "hubs" }, { scale: 0.21, rung: "stations" }, 9, "wheel");
    now += ZOOM_REST_MS;
    zooms.rest();
    const [span, ...others] = await telemetry.spans();
    expect(others).toEqual([]);
    expect(span).toMatchObject({ name: "subway.zoom.gesture", attributes: { "subway.zoom.by": "wheel", "subway.scale.from": 0.1, "subway.scale.to": 0.21, "subway.rung.from": "hubs", "subway.rung.to": "stations", "subway.zoom.frames": 2, "subway.frame.slowest": 9 } });
    expect(span!.events.map((e) => e.name)).toEqual(["subway.rung"]);
    const metrics = await telemetry.metricPoints();
    expect(metrics.map((m) => m.name).sort()).toEqual(expect.arrayContaining(["subway.frame.duration", "subway.zooms"]));
  });

  it("is one span for each zoom, and a stop with no open zoom makes none", async () => {
    const zooms = new ZoomTrace(() => 0);
    zooms.stop();
    for (const by of ["wheel", "button"]) {
      zooms.frame({ scale: 1, rung: "lines" }, { scale: 2, rung: "platforms" }, 1, by);
      zooms.stop();
    }
    assertSpansEnded(telemetry);
    expect((await telemetry.spans()).map((s) => s.attributes["subway.zoom.by"])).toEqual(["wheel", "button"]);
  });
});

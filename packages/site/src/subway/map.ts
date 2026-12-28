import { zoomPlan, type ZoomLadder } from "@mark1russell7/highways";
import type { SubwayFile } from "./file.ts";
import { subwayGraph, textRoom } from "./graph.ts";
import ladder from "./ladder.json" with { type: "json" };
import { subwayPlane } from "./plane.ts";
import type { SubwayMap } from "./procedures.ts";

/** The steps of the map as data. The rule that reads them is in the package `highways`, and it does not know the subway. */
export const SUBWAY_LADDER = ladder as unknown as ZoomLadder;

/** This function makes the map from its file: the plane, the graph and the zoom plan. */
export function subwayMap(file: SubwayFile): SubwayMap {
  const plane = subwayPlane();
  const graph = subwayGraph(file, plane);
  return { file, plane, graph, ladder: SUBWAY_LADDER, plan: zoomPlan(graph, SUBWAY_LADDER, textRoom) };
}

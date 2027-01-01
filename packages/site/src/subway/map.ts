import { zoomMarkControl, zoomPlan, type ZoomGraph, type ZoomLadder, type ZoomPlan } from "@mark1russell7/highways";
import { shoreOnPlane } from "./beyond.ts";
import type { LandFile, SubwayFile } from "./file.ts";
import { subwayGraph, textRoom } from "./graph.ts";
import ladder from "./ladder.json" with { type: "json" };
import type { MarkFile } from "./mark-file.ts";
import { subwayPlane, type SubwayPlane } from "./plane.ts";
import type { SubwayMap } from "./procedures.ts";

/** The steps of the map as data. The rule that reads them is in the package `highways`, and it does not know the subway. */
export const SUBWAY_LADDER = ladder as unknown as ZoomLadder;

/**
 * This function gives the plan that had the fault of a mark, so a test can show that the mark finds the fault again.
 * It is the older rule of the mark or of its kind. For a node that was at a wrong place, it is the rule of the page with the node at that place.
 */
function olderPlans(graph: ZoomGraph, plane: SubwayPlane): (mark: Pick<MarkFile, "kind" | "node" | "was" | "older">) => ZoomPlan {
  const plans = new Map<string, ZoomPlan>();
  return ({ kind, node, was, older }) => {
    const back = older === undefined && was !== undefined ? plane.toPlane([was.lon, was.lat]) : undefined;
    const rules = older ?? (back === undefined ? zoomMarkControl(kind) : {});
    const key = JSON.stringify([rules, back === undefined ? [] : [node, back]]);
    const nodes = back === undefined ? graph.nodes : graph.nodes.map((n) => (n.id === node ? { ...n, ...back } : n));
    return plans.get(key) ?? plans.set(key, zoomPlan({ ...graph, nodes }, SUBWAY_LADDER, textRoom, rules)).get(key)!;
  };
}

/** This function makes the map from its two files: the plane, the graph, the zoom plan and the shore. */
export function subwayMap(file: SubwayFile, land: LandFile): SubwayMap {
  const plane = subwayPlane();
  const graph = subwayGraph(file, plane);
  return { file, plane, graph, ladder: SUBWAY_LADDER, plan: zoomPlan(graph, SUBWAY_LADDER, textRoom), older: olderPlans(graph, plane), shore: shoreOnPlane(land, plane) };
}

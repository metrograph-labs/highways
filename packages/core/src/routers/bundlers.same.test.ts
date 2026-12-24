import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { CASES } from "../cases.ts";
import { FIXTURES, makeFixture } from "../fixtures.ts";
import type { Graph, Router } from "../model.ts";
import { laneRoutes, runKey, segmentsOf } from "../segments.ts";
import { ROUTERS } from "./index.ts";
import { trunksRouter } from "./trunks.ts";
import { withoutRoom } from "./without-room.ts";

// The digests of the routers `trunks`, `trunks-all`, `shared` and `shared-all` before the step `highway` (HWY-STEP).
// The highway strategies `keys` and `shared-ways` read these routers. The routers must give the same bytes.
// LANE-ORDER changed the lane order of the cyclic runs of five digests: `shared` and `shared-all` on `case-dense-groups` and `small-clustered`,
// and `shared-all` on `case-many-groups`. The points of the routes did not change.
// The containment test then read the pad of a box in the next bucket of the grid. That removed corners in a pad, and it changed the digest of `trunks` on `case-dense-groups`.
// ROUTE-TIE changed three digests of `shared` and `shared-all`: a tie of two shared paths goes to the geometry, not to the order of the search. `trunks` shares no way in the search, so it keeps its bytes.
const BEFORE: Readonly<Record<string, string>> = {
  "case-dense-groups/trunks": "cbcfd79a6c1ce962021c7727b7fc1d76f697d9207a362510288f0982cd283440",
  "case-dense-groups/trunks-all": "7caa5d1cab9a9086f9b14cf6003ad521e7ca0f0a6b16eea5bfce8126fd9dd998",
  "case-dense-groups/shared": "ec3dc80c9ef516ab4a42c848516e8a19d9864c174d59ce4f1e52a83399070179",
  "case-dense-groups/shared-all": "111f970bb8198d16cd30856239b4f34383ab6197addb2719e390f80fe062ed80",
  "case-hub-chain/trunks": "872bfc0ee81c1216723afc372908dc76bdac7dd544e0a40f56743c4c233d14c9",
  "case-hub-chain/trunks-all": "8adfa12006d9a7ca87f5aa850927129a2f3985c2a0dc86491c4904036cb42c76",
  "case-hub-chain/shared": "40c8647849b6782adb7bba7e7b14a57c5689590e02727a9c2d82672151be4239",
  "case-hub-chain/shared-all": "fbd13f3bf72af4b76c5c6c682b192724d429ed4f8260efe50b250bb91ae17d80",
  "case-many-groups/trunks": "c8b476e28be45c8572abf91b88109c59c7e0a4675331088e318ccce81c663f4d",
  "case-many-groups/trunks-all": "92c86e2588f5935cef8d8c0f2fc23324c55b48f637e3be4f7e239df86a7170f8",
  "case-many-groups/shared": "bfca98a2a9cb6e3e6ca6c0294be334f87ddc106fb0a1cb9044b88e31420fecb2",
  "case-many-groups/shared-all": "3a2e7260b80494256712b29804b7c7a0da1971f8c5ab9eb05444eb4e8506cb1b",
  "small-clustered/trunks": "4b2dbffeb4a701c5310307de518943512ff4f3e23c7522ef4badce044a329411",
  "small-clustered/trunks-all": "72f57d5ee1367d5cfde4b1069937771a34eea190ca23b62045e4b63a7e96a8ac",
  "small-clustered/shared": "1210cdcc13e4d7627928032db6c9d1620d598f4d67ad3b403f3a8f620fb0f1de",
  "small-clustered/shared-all": "bb8537a672cffe07d4622d639a13e45f7b5b1d4e2c1f75f4a7831e0275ed18e9",
};

const routers: readonly Router[] = [
  ROUTERS.find((r) => r.name === "trunks")!,
  trunksRouter({ name: "trunks-all", rule: () => "all" }),
  ROUTERS.find((r) => r.name === "shared")!,
  ROUTERS.find((r) => r.name === "shared-all")!,
];

const graphs: readonly (readonly [string, () => Graph])[] = [
  ...CASES.map((c) => [c.name, c.make] as const),
  ["small-clustered", () => makeFixture(FIXTURES.find((f) => f.name === "small-clustered")!)],
];

/** This function gives the digest of the routes, the run keys and the lane routes of a router on a graph. */
function digest(router: Router, graph: Graph): string {
  // The field `room` tells the free room of a way and moves no route. With no room, the lanes keep their old form, so each digest also pins that form.
  const result = withoutRoom(router.route(graph));
  const segments = segmentsOf(result);
  const keys = segments.segments.filter((s) => s.count > 1).map((s) => runKey(s.edges));
  const lanes = laneRoutes(segments, new Set(keys), 2.4, 16);
  return createHash("sha256").update(JSON.stringify({ result, keys, lanes })).digest("hex");
}

describe("the routers that the highway strategies read (HWY-STEP)", () => {
  it("give the same bytes as before the step highway", () => {
    const now: Record<string, string> = {};
    for (const [name, make] of graphs) for (const router of routers) now[`${name}/${router.name}`] = digest(router, make());
    expect(now).toEqual(BEFORE);
  });
});

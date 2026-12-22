---
"@mark1russell7/highways": patch
---

The screen has the measures that the research notes ask for: the ink over its floor, the tracing load, the ink hot spots, the monotone share, the leg alignment, the badge overlaps, the loops of the shared segments, the thin lanes and the growth of the wide links with the zoom, and the curvature extrema. `M1.openGaps` gives the area of the board after its gaps open to the lanes, and `M4.laneOnly` counts the lanes that go through a box although their route does not. New exports of `/bench`: `inkFloor`, `inkOverFloor`, `hotSpots`, `networkLoops`, `legAlignment`, `monotoneShare`, `badgeOverlaps`, `thinLanes`, `wideLinkGrowth`, `curvatureExtrema`, `openGapsArea` and `lanesOnlyThrough`. `routeGaps` of the room gives the need of each gap for routes that are already there, and `LinkFaultOptions` has the callback `onThrough`.

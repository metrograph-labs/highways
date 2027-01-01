---
"@mark1russell7/highways": minor
---

A zoom view with no stroke points to the nearest track. `zoomFrame` gives the field `nearest`, on the frame and on each layer with no stroke: the track, the nearest point of its stroke and the distance. `ZoomPlan` has the new method `nearestTrack`, and the functions `nearestPlace` and `guideShare` are new.

`ZoomRules` has the new field `beyond`. With `none`, such a view is empty, as before. `checkZoom` and `checkZoomMark` no longer report `empty` for a view that names its nearest track. A rung that draws nothing is still `empty`. This is a MINOR version, because the result of the two checks changes before 1.0.0.

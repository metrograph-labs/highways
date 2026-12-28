---
"@mark1russell7/highways": patch
---

The new function `zoomPlan` gives the picture of a graph at each scale from a ladder of steps. The ladder is data: each step names its strokes (one shape, merged trunks or lanes) and its nodes. The step of a scale comes from `pickLevel`. Each label has one range of scales, so no label goes over another label at any scale.

`recordZoom` and `checkZoom` find an empty frame, a label over a label, a missing step and a way back that is different. `checkZoomMark` runs a mark of a person as a test case.

This version is a PATCH: before 1.0.0, a new feature raises the PATCH number. No existing name, signature or route changes.

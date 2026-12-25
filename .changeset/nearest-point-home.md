---
"@mark1russell7/highways": minor
---

Changed: each nearest point of a segment comes from `nearestShare`, `nearestOnSegment` or `pointSegmentDistance` of `@mark1russell7/layout-contract`. The public API stays the same.

This version is a MINOR before 1.0: the routes of `highway/meet` and `highway/frechet` change on a few boards, because a limit is at the last bit of a distance. Their fingerprints are new. The other 105 fingerprints stay the same.

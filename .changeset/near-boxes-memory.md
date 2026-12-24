---
"@mark1russell7/highways": patch
---

`measureQuality` needs less memory on a large board. It keeps the near boxes of a segment only when two or more routes draw the segment, and it keeps 1 000 000 entries at most. Before, a board of 100 000 nodes with the router `plugs` used all of a heap of 4 GB. No value changes. The progress lines of `runSuite` now name the router and the part of a large cell before the part starts.

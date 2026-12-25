---
"@mark1russell7/highways": patch
---

New: the level operator `follow`, the option `most` of `medoid`, and the helpers `holdLevel`, `morphLine`, `morphShare`, `strokeLanes` and `strokeGaps`. Each default keeps its output.

Fixed: the level operators `simplify` and `anchor` kept the old field `through` of a link that they moved out of a box, or into a box.

---
"@mark1russell7/highways": patch
---

PATCH: the new highway strategy `corridors+split-hysteresis` and its gate `splitHysteresisGate`, with no change of a default. An edge leaves its highway after some runs with a narrow gap or a long detour, and it joins again after more calm runs. A plan keeps the memory in the new optional field `splits`. The new measure `Z13.flicker` counts the joins and the leaves of each edge over the seeded edits, and `compareAnyStep` has the new option `edits`.

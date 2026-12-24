---
"@mark1russell7/highways": patch
---

PATCH: one new grouping rule by key, `group/incumbent`. With the option `previous`, a small edit changes few groups. New exports: `incumbentGroups`, `INCUMBENT_DEFAULTS`, `bestResponses`, `groupPotential` and their types.

PATCH: four new room strategies by key, with no change of a default: `room/squeeze`, `room/displace`, `room/seams` and `room/gusset`. A `Gap` has the new optional field `moves`, with one shift for each box, and `openGaps` reads it. New exports: `squeezeRoom`, `displaceRoom`, `seamRoom`, `gussetRoom`, their defaults and option types, `GUSSET_FADES` and `MoveOptions`.

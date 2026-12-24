---
"@mark1russell7/highways": patch
---

PATCH: a new operator by key, `levels/gate`. No default changes.

- Each link of a level keeps the sides of the link of the level before it, or of the drawing before an edit. It takes new sides only when they win by the option `margin`.
- New exports: `gateLevels`, `sidesOfLinks`, `sideFlips`, `GATE_DEFAULTS`, `GATE_SCHEMA` and the types `GateOptions`, `GateSettings`, `LinkSides` and `SideFlips`.

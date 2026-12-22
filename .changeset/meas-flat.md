---
"@mark1russell7/highways": patch
---

A row of `MEASURES` can have the field `inactive`: the reason why each correct output has the same value. Ten measures have it, for example `route.level.link-ends`. `activeMeasures` gives the other measures, and `guardMeasure` refuses an inactive measure as a guard. A record of the screen has no `route.bundle.runs` when the result has no shared segment. `passesQ95` and `Q95_FLOOR` give the guard on the stretch with a floor of 1.1. This version is a PATCH: it adds exports, and it corrects a measure.

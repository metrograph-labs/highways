---
"@mark1russell7/highways": patch
---

PATCH: the opt-in router `rules` has a new term and a new preset. No default changes.

- The term `direction` turns each leg toward the nearest direction of a field (RULE-004). The field `directions` of a rule gives the number of directions, from 2 to 16.
- The preset `magnetic` has this term with 8 directions, as on a transit map.
- New export: `MAGNETIC_RULES`. The types `RuleTerm` and `RulePreset` have one more value each.

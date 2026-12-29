# The targets of the measures

Each measure of the file `kpi.json` of the site has a target with its date, or the reason for no target. A test holds this rule. The dates are in `packages/site/src/kpi-targets.ts`.

| Measure | 2026-12-22 | Target |
| --- | --- | --- |
| `results-lag` | 1 | At most 1 by 2026-12-31 |
| `results-unread` | 15 | 0 by 2027-01-31 |
| `playground-live`, `coverage-shown`, `atlas-live`, `explorer-live` | 1 | 1 by 2026-12-31 |
| `cards-curve-share` | 83.4 % | 100 % by 2027-01-31 |
| `steps-with-20-operators` | 1 | Each step by 2027-03-31 |
| `distinct-variants` | 261 | 1000 by 2027-03-31 |
| `grammar-points-screened` | no record | 10,000 by 2027-03-31 |
| `strategies-screened` | 123 | Each operator of the registry by 2027-01-31 |
| `strategies-measured-full` | 0 | Each operator of the registry by 2027-03-31 |
| `input-families` | 31 | 100 by 2027-03-31 |
| `fitted-share` | 0.6 % | 10 % by 2027-03-31 |

A date of 2026-12-31 is for a measure that must hold its value at each build. A date of 2027-01-31 is for a gap that a read or a sweep closes. A date of 2027-03-31 is for the next power of ten, or for a share of the registry.

The measures `cards-with-curves`, `operators`, `operators-<step>`, `keyed-operators`, `keyed-operators-<step>`, `physical-operators`, `physical-operators-<step>`, `grammar-strategies`, `grammar-points-distinct`, `views-generated` and `solved-share` have no target. Each one gives its reason in the field `noTarget`. The published file shows the reason. The build stops for a measure with no target and no reason.

A target only gets stricter. A missed date stays in the list, so the gap stays in view.

---
"@mark1russell7/highways": minor
---

The default fit of `routePortfolio` takes its time target from measured residuals, one target for each size band. At 41 to 64 nodes, the rule `all` at the cap 1.5 runs `hw:growth` again, and the rule `collection` at the cap 1.25 runs `hw:lanes`. Up to 24 nodes, three cells of the caps 1.1 and 1.25 run fewer members. At 25 to 40 nodes, the rule `all` at the cap 1.1 runs its second member at all sizes. The default rule and cap (`collection` at 1.5) do not change.

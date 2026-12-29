---
"@mark1russell7/highways": minor
---

Two new opt-in routers solve the rules of a drawing, and the rule files have a new guard. No default changes.

- `energyStrategy` takes Newton steps on the rules plus a barrier at the boxes. Its option `spread` spreads each step along the route. The options `ink`, `clutter` and `levels` add the losses of the drawn image.
- `xpbdStrategy` moves the routes onto one rule at a time. Its option `least` asks for a gap between two routes with no compliance. A smaller gap can stay.
- The guard `moves` of a rule file limits each step to half of the distance to the nearest box edge or leg. So a step adds no crossing.
- The variable `bends` of a rule file moves each bend with all routes that share it. So a shared way stays shared. The term `barrier` is new.

`descentFaults` tells if the method of a solver can take a rule set.

The space `routeSpace` has the points `energy` and `xpbd`, so a seeded sample of it gives other configs. `routeDrawSpace` leaves them out and gives the same configs as before. The types `RuleTerm`, `RuleGuard`, `RuleVariable` and the option `descent` have new values.

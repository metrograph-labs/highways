---
"@mark1russell7/highways": patch
---

PATCH: three new operators by key and two new measures. No default changes.

- `room/market` gives each place of a gap a price for its width, and the links go around the costly places. New exports: `marketRoom`, `runMarket`, `capPrices`, `MARKET_DEFAULTS` and the types of the market.
- `room/badges` opens the gap of a short shared line with no place for its count badge. New exports: `badgeRoom`, `placeBadges`, `lineCrossings`, `BADGE_DEFAULTS`, `BADGE_SHIFTS` and the types of the badges.
- `curve/river` moves the lanes from one bundle to the next one in one shift. `highwayCurves` has the new optional option `river`, and `benchHighways` reads it. New exports: `riverCurve`, `RIVER_DEFAULTS` and `RiverOptions`.
- `measureMerges` reads the lane distance at the ends of the bundles. `measureBadges` counts the badges that cover a box, a badge or a crossing.

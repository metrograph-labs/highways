---
"@mark1russell7/highways": minor
---

Each keyed router has a fingerprint: a hash of its routes on fixed probe boards. `routerEntries` gives each keyed router with its field `fingerprint`, and `ENTRY_FINGERPRINTS` is the table of the release. A consumer routes again only the routers with a changed fingerprint. `readEntry`, `fingerprintProbes` and `fingerprintFindings` read and compare the table.

---
"@mark1russell7/highways": patch
---

The routes along one highway plan need less memory. The function keeps no lists for a next plan, and it makes the reverse of a route one time, not one time for each shared run. On a dense board of 1,000 boxes and 4,000 edges, the peak of the router `gaps` is 260 MB or less in place of 376 MB. No route, no lane order and no count of the work changes.

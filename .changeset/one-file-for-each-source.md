---
"@mark1russell7/highways": patch
---

A user of one function gets only the code of that function. The build has one output file for each source file, and `package.json` has `sideEffects: false`. A bundle with the one import `polylineLength` falls from 943,501 to 154 minified bytes, and a bundle with `sharedRouter` falls to 77,755.

This version is a PATCH: no name, no signature and no route changes. The package has only the entry `.`, so no user can import a path in `build/`.

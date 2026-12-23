# The caps of the heap gate of the bench

The file `cells.json` is the input of the gate `scripts/bench-heap.ts` (BENCH-HEAP). The job `heap` of the workflow `Heap` runs the gate.

- A cell is the work of the suite for one router. The board is `huge-clustered` with 10 000 nodes.
- The routers are the routers of the nightly parts of 100 000 nodes.
- The part `run` has the routes, the hard rules and the quality. The part `all` also has the other measures of the suite.
- Each cell runs in its own process with a heap cap. V8 stops a process that needs more, and the gate then fails.
- `leastMb` is the least heap of the cell: the smallest cap that it passes, to 5%. The flags of the heap gate fix the order of the collections, so the value repeats.
- The cap is `leastMb` times the square root of 2. So a cell that needs twice its memory fails.
- The gate counts heap, not RSS. So the load of other processes does not change its verdict.
- A process that stops for another reason, or that passes its time limit, is a no read. A no read fails the gate.

The first fault of the gate is real: with the code before BENCH-HEAP, `plugs:run` needs 478 MB, and its cap is 338 MB. The two cells of `straight` failed too.

To change a value, start `node scripts/bench-heap.ts --least --cells <name>`. Change it only after a change that moves the memory of a cell with a good reason, and write the reason in the pull request.

The dispatch input `nightly-cells` of the workflow `Heap` runs the routers `straight` and `plugs` at 100 000 nodes with the default heap of Node.

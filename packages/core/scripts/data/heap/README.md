# The budgets of the heap gate

The file `budgets.json` is the input of the heap gate `scripts/heap.ts` (HEAP-GATE). The job `heap` of the workflow `CI` runs the gate.

- Each router of the file routes the dense board of ROUTE-SCALE in its own process.
- A read of a router has two values: its peak RSS, and the bytes that the route allocated.
- Each limit is the worst value of 5 or more CI runs plus their spread, with no margin factor. The spread is the largest value minus the smallest value.
- A limit is at least one step above the worst run. A step is 16 MB for the peak and 5% for the count. A change below a step does not count.
- V8 flags fix the order of the collections and the seeds, because the time of a collection moved the peak. Before the flags, the peak of `gaps` was 274 to 377 MB on three runs of one source.
- A router whose peak varies by more than 10% has no limit on the peak. Its allocation count decides alone. Two processes give counts that differ by 0.3% or less.
- The heap cap of a process is its worst peak times `capRatio`, and at least `capFloorMb`. The cap stops a process that grows without end, and it is not a limit.
- A router with the value `null` has no read. It runs with the cap `measureCapMb`, and it fails the gate as a no read. The log and the artifact hold its first read.

To change the reads, take the artifact `heap-gate` or the log of the job `heap` of CI runs, and give them to `scripts/heap-budgets.ts`. Use `--replace` after a change that moves the memory of a router. Do not measure on a local machine, because the load of other processes changes the RSS.

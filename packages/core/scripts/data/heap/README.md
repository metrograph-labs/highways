# The budgets of the heap gate

The file `budgets.json` is the input of the heap gate `scripts/heap.ts` (HEAP-GATE). The workflow `Heap` runs the gate.

- Each router of the file routes the dense board of ROUTE-SCALE in its own processes.
- A read of a router has three values: its peak live data, its peak RSS, and the bytes that the route allocated.
- Each limit is the worst value of 5 or more CI runs plus their spread, with no margin factor. The spread is the largest value minus the smallest value.
- A limit is at least one step above the worst run. A change below a step does not count.
- A step is 2 MB or 5% for the live data, 16 MB for the peak RSS, and 5% for the count.
- The routers `search` and `interchanges` allocate 50 GB or more, so their young space is larger. Their two peaks have a step of 128 MB.
- A router whose peak RSS varies by more than 10% has no limit on that peak. Its live data and its allocation count then decide.
- The heap cap of a process is its worst peak RSS times `capRatio`, and at least `capFloorMb`. The cap stops a process that grows without end, and it is not a limit.
- A router with the value `null` has no read. It runs with the cap `measureCapMb`, and it fails the gate as a no read. The log and the artifact hold its first read.

## The two processes of a router

- The first process counts the allocated bytes. Its flags fix the order of the collections and the seeds.
- The second process reads the live data and the peak RSS. There, each collection of V8 is a full one, and the young space has a fixed size.
- The heap after a full collection holds only live data. The read is the largest such heap plus its typed arrays, minus the same sum before the route.
- Full collections make V8 compile functions again, and that adds to the count. So the count has its own process.

## Why the peak RSS alone is not a measure

The gate had one process for each router, and its peak RSS had a limit. V8 grows its young space by the data that lives at a collection. So a small change of the data before the route moved the peak, with equal routes and an equal count.

These reads come from one shared computer and one commit of `main`, with Node 26.15.0. The process kept 0 to 5 MB of data before the route.

| Read | `plugs` (MB) | `trunks` (MB) | `shared` (MB) |
|---|---:|---:|---:|
| Peak RSS of the old process | 156 to 194 | 160 to 198 | 422 to 425 |
| Peak RSS with a fixed young space only | 159 to 172 | 157 to 161 | 368 to 406 |
| Peak RSS with full collections | 151 to 154 | 148 to 153 | 280 to 283 |
| Peak live data above the start | 12.5 to 12.6 | 8.0 to 8.1 | 126.3 to 126.4 |

The reads of `shared` in the old process are two runs with no such data.

A fault shows the difference. The corner search kept an array of 2 KB for each search, which is 8.6 MB for `trunks`. The live data failed at 16.4 MB against a limit of 10 MB. The old peak was 173 MB, below its limit of 188 MB.

A shift of the collections by 0 to 12 MB of allocations moves the live data of the other 13 routers by 1 MB or less. The live data of `interchanges` moves from 291 to 397 MB, because its peak is short and its collections are 128 MB apart. With a young space of 16 MB, its route takes more than 8 minutes.

## How to change the reads

Take the artifact `heap-gate` or the log of the job `heap` of CI runs, and give them to `scripts/heap-budgets.ts`. Use `--replace` after a change that moves the memory of a router. Do not take the budgets from a local machine, because the count and the RSS follow the computer.

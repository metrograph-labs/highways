# The start of the site pages

This page tells what the start page (`index.html`) and the compare page (`compare.html`) load before they start. It tells what the first long task does, which change made the two pages small, and which gate keeps them small.

## What the first load had

The two pages had the code of each strategy. They use only the names, the descriptions, the options and the limits, because a worker runs each strategy. Each worker has its own copy of that code, so the copy of the page did no work.

The numbers are bytes with gzip at commit `725c919e`. The share of a module is its part of the built text.

| Part | Start page | Compare page |
| --- | ---: | ---: |
| HTML | 2,575 | 1,807 |
| Scripts | 364,791 | 353,800 |
| Style sheet | 6,704 | 6,704 |
| **Sum** | **374,070** | **362,311** |

The ten largest modules of each page:

| Start page | Bytes | Share | Compare page | Bytes | Share |
| --- | ---: | ---: | --- | ---: | ---: |
| `strategies/schemas.ts` | 26,899 | 7.2% | `strategies/schemas.ts` | 26,899 | 7.4% |
| `marked` | 21,368 | 5.7% | `marked` | 21,368 | 5.9% |
| `strategies/builtins.ts` | 10,101 | 2.7% | Markdown and other text | 10,108 | 2.8% |
| `families/weekly.ts` | 9,757 | 2.6% | `strategies/builtins.ts` | 10,101 | 2.8% |
| `layout-contract` | 9,031 | 2.4% | `families/weekly.ts` | 9,757 | 2.7% |
| Markdown and other text | 9,027 | 2.4% | `layout-contract` | 9,031 | 2.5% |
| `bench/screen/measures.ts` | 6,918 | 1.8% | `bench/screen/measures.ts` | 6,918 | 1.9% |
| `visibility.ts` | 6,478 | 1.7% | `visibility.ts` | 6,478 | 1.8% |
| `view.ts` of the site | 5,933 | 1.6% | `rigor-generators` | 5,527 | 1.5% |
| `index.ts` of the site | 5,887 | 1.6% | `bench/quality.ts` | 4,511 | 1.2% |

No single module is the cause. The start page has 65,594 bytes of highway plans, 41,990 bytes of strategies and 35,916 bytes of routers.

## What the long task does

A CPU profile of the start gives the share of each function. The CPU has a slowdown of 4. The profile comes from one shared computer, so only the shares count, and the times are no evidence.

| Start page | Share | Compare page | Share |
| --- | ---: | --- | ---: |
| The start of the module `main` | 26.2% | `show`, the first drawing of the tables | 22.4% |
| The callback at line 65 of `index.ts`, the start of the worker | 5.8% | The start of the module `compare` | 12.4% |
| `showChosenRouter`, which reads the layout | 4.9% | The callback at line 80 of `compare.ts` | 5.5% |
| The start of the chunk `gen-controls` | 4.9% | `formatValue` | 4.9% |
| `getRegex` of `marked` | 3.8% | The start of the chunk `gen-controls` | 4.8% |
| Garbage collection | 2.5% | Garbage collection | 4.5% |
| The start of the chunk `option-control` | 2.1% | `getRegex` of `marked` | 4.3% |
| `blockTokens` of `marked` | 1.8% | `optionControl` | 3.1% |
| `#a` of `marked` | 1.7% | The start of the chunk `option-control` | 2.5% |
| The callback at line 185 of `strategies/model.ts` | 1.5% | `blockTokens` of `marked` | 2.1% |

The profile does not name the time to parse the scripts. The profiler puts that time in `(program)`, and it is not a part of the shares.

## The change

- The build puts the texts of the registry in place of its code for the pages (`page-registry.ts`). A test compares each fact that a page reads with the registry that has the code. The two worker files keep each byte.
- The map loads the code of the curves at the first curve that is not straight (`curve-load.ts`). The first drawing has straight curves.

| First load | Before | After | Change |
| --- | ---: | ---: | ---: |
| `index.html` | 374,070 | 170,984 | -54% |
| `compare.html` | 362,311 | 142,186 | -61% |
| `examples.html` | 290,289 | 133,758 | -54% |

The code of the curves is 148 kB with gzip, because it holds the code of the other strategies too. A visitor waits for it one time, at the first pick of a curve.

## The budget and its gate

The law of a page start is `pageStart` of `@mark1russell7/capacity`. The classes of device and their limits are in `page-start.ts`, with the source of each number. The table has no measured time. The start is the time of the network from the law. The longest task is an estimate: 0.25 ms for each KiB of text, times the slow-down of the class.

| Page | Class | Bytes | Limit | Start (law) | Limit | Longest task (estimate) | Limit |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `index.html` | slow computer | 170,984 | 307,200 | 7,420 ms | 10,000 ms | 860 ms | 1,500 ms |
| `index.html` | phone | 170,984 | 307,200 | 2,075 ms | 3,000 ms | 573 ms | 1,000 ms |
| `index.html` | headset | 170,984 | 614,400 | 499 ms | 1,500 ms | 573 ms | 1,000 ms |
| `compare.html` | slow computer | 142,186 | 307,200 | 6,844 ms | 10,000 ms | 746 ms | 1,500 ms |
| `compare.html` | phone | 142,186 | 307,200 | 1,915 ms | 3,000 ms | 497 ms | 1,000 ms |
| `compare.html` | headset | 142,186 | 614,400 | 470 ms | 1,500 ms | 497 ms | 1,000 ms |

- `pnpm run build` of the site starts `scripts/page-start.ts`. It counts the HTML, the scripts and the style sheets of each page, with no browser. A page over a limit stops the build.
- `@mark1russell7/site-pages` reads the tags of a page and the graph of its modules. The gate has no reader of its own.
- The gate stops the build of commit `725c919e` with 14 measures over their limits.
- `scripts/page-start-timed.ts` measures five cold starts in a browser for each page and class. Runs that differ too much have no read, and no read is not a pass.
- The workflow [`page-start.yml`](../../.github/workflows/page-start.yml) starts that script for each ready pull request that changes the site, the core or the lockfile. A start over a limit fails the job, and a noisy set of starts fails it too.
- The build alone does not see a long task that comes from few bytes, for example a slow loop. The timed starts see it on the two pages that they open.
- The count leaves out the two workers and the benchmark data that the page reads later. It also leaves out the style sheet of the web font, which comes from another origin.

## The times from a browser in CI

The [run 53093093668](https://github.com/metrograph-labs/highways/actions/runs/53093093668) of `page-start.yml` on 2027-01-01 timed the change of #657 before its merge. Each cell is the median of five cold starts. Each of the 30 starts is inside its limits.

| Page | Class | Start | Limit | Longest task | Limit |
| --- | --- | ---: | ---: | ---: | ---: |
| `index.html` | slow computer | 8,329 ms | 10,000 ms | 487 ms | 1,500 ms |
| `index.html` | phone | 2,545 ms | 3,000 ms | 324 ms | 1,000 ms |
| `index.html` | headset | 928 ms | 1,500 ms | 315 ms | 1,000 ms |
| `compare.html` | slow computer | 7,402 ms | 10,000 ms | 453 ms | 1,500 ms |
| `compare.html` | phone | 2,209 ms | 3,000 ms | 292 ms | 1,000 ms |
| `compare.html` | headset | 790 ms | 1,500 ms | 299 ms | 1,000 ms |

- Each measured start is longer than the start from the law in that run, by 0.3 to 0.8 s. The law has only the time of the network.
- Each measured task is shorter than its estimate.

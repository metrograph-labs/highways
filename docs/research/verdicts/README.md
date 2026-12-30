# The verdict snapshots

Each file `<set>-<step>.json` holds the verdicts of one screen against the default of its step. `STEP_BASE` of `screen-verdict.ts` gives the defaults. The [results page](https://metrograph-labs.github.io/highways/results.html) of the site reads these files at build time.

## The fields

- The header has `set`, `step`, `base`, `level`, `run`, `commit`, `date` and `core`. A snapshot from VERDICT-RUN on also has `script`, the commit of the script.
- `baseWays` has the shared ways of the base: the sum, the count of boards with a way and the ways on each family. On a family with 0, the verdict compares with single routes ([the read](../KEY-ARMS.md)).
- The 15 snapshots of 2026-11 got `baseWays` later, from a run of only the base on the core 0.20.0: `node packages/core/scripts/base-ways.ts <snapshot>`.
- `run` is the id of the run of the workflow `Screen` that gave the records. `commit` is the commit of the records.
- `core` is the version of `@mark1russell7/highways` at that commit.
- Each line of `rows` is one verdict: a strategy on a guard measure, with its label, its families and its breadth.
- The rows are the built-in strategies of the step at the checkout, without the default. On the 15 screens of 2026-11, this rule gives 1,137 of 1,500 rows exactly.
- `verified` is the stamp of the last read on a later core with the same rows. It has `core`, `run`, `commit` and `date`. The rows stay those of the first run.
- A snapshot with a router that has no lanes also has `limits`. Each line gives the rise of B11 over `corners` on one input, the limit and the label.

## The verdicts against an other base

The keep rule of an idea can name an other base than the default of its step. The folder [`own-base/`](own-base/) has these snapshots, each with its records in a `.jsonl.gz` file of the same name. A test reads each verdict again from its records.

## How to make a snapshot

The job `screen` of the workflow `Screen` writes `verdict.json` for a screen of a whole step. To commit it, copy it to `<set>-<step>.json`.

To make a snapshot by hand:

1. Find the id of a finished run of the workflow `Screen`.
2. Download its artifact into a new empty folder: `gh run download <run> -D <dir>/<run>`.
3. In `packages/core`, start `node scripts/screen-verdict.ts <dir>/<run>/<artifact>/screen.jsonl --snapshot`.

- The script takes the run and the commit from the path of the artifact. `--run` and `--commit` set them.
- `--date` sets the date. The default is today.
- `--core` sets the version of the core. The default is the version of the checkout.
- `--default` sets the default. The default of each step is in `STEP_BASE`.
- `--all-json <file>` writes the rows of each strategy of the records, also the opt-in strategies.
- `--check <snapshot>` reads the rows of a snapshot again from these records. A moved label or a missing row gives the exit code 1.

## The records of a snapshot

GitHub keeps the artifact of a run for 90 days. The folder [`records/`](records/) keeps the records of each snapshot with no time limit.

- The name of a file is `<run>-<set>-<step>.jsonl.gz`, from the header of the snapshot.
- A line has only the fields that a verdict reads. The files of CI have 1.8 MB in total.
- Each new snapshot needs its file. In `packages/core`, start `node scripts/verdict-records.ts <screen.jsonl> --for <snapshot>`.
- The script reads the rows from the full records and from the small records. A difference stops it.
- A test reads the snapshots again from these files, except the step `highway`. The workflow `Verdict check` reads all of them.
- To read other measures of an old screen, start the screen again. The small records do not have them.

## How to read a snapshot on a later core

A new release can leave the verdicts as they are. A read on the new core tells if they changed.

1. Start the workflow `Screen` on the same set and step. The job writes `verdict.json`.
2. Download the artifact into a new empty folder.
3. From the root, start `node packages/site/scripts/verdict-verify.ts docs/research/verdicts/<set>-<step>.json <dir>/verdict.json --stamp`.

One run can read all 15 snapshots (SCREEN-MATRIX). Give `set` and `step` as JSON lists, with `-f set=["screen-v1","screen-v2","screen-v3"]` and `-f step=["router","highway","plugs","levels","whole"]`.

- Each set and step gets its own job and its own artifact. The matrix runs 3 jobs at one time.
- The job `stamps` of that run reads each committed snapshot against its verdict (STAMP-ON-RELEASE). Its artifact `stamps-<sha>` holds the snapshots with the same rows and their new stamps.
- On `main`, the job `land` pushes the stamps to the branch `verdict-data`. The site and the test of CI count them there, with no commit.
- The job `stamps-pr` lands the read on the branch `stamps/verdicts` and opens a draft pull request. A later read updates the open one.
- The job `notice` tells the owner when a job of the read failed. It opens one issue, and each later failed run adds one comment. The variable `NOTICE_ASSIGNEE` gives the login of the owner.
- These two jobs are not in the workflow yet. `notes/stamps-pull-request.patch` adds them. Their scripts are `snapshots-land.ts`, `stamps-request.ts` and `read-notice.ts`.
- A row that differs, or a snapshot with no read, fails the job `stamps`. The job does not stamp that snapshot.
- The input `minutes` is the time limit of each job. On 2026-11-07, the job of `highway` on `screen-v3` took 33 minutes. Give 60 or more.
- A paired screen takes one set and one step. A paired screen of a list fails in its first step.

- The script compares the fields of each row that the page shows: the label, the plain sign, the means, `p`, the families and the breadth.
- With the same rows, it writes the stamp `verified`. Commit the stamp. The page then tells "measured on" the first core and "verified on" the new core.
- With a row that differs, it gives the exit code 1 and each row. Then make a new snapshot with its rows, by the rule below.
- The measure `results-unread` of `kpi.json` counts the snapshots with no read on the minor of the engine.
- The measure `results-lag` gives the most minors that the last read of a snapshot is behind the engine. A stamp is a read. The target is at most 1.
- A test of CI holds the target. It fails when `results-lag` on the version of the core is more than 1. Thus a release of a second minor waits for the stamps of the first.
- The test also reads the benchmark record, with the rule of the Pages build: the later of the branch `bench-data` and `docs/research/bench/`. It starts no fetch. A checkout with no such branch keeps the committed snapshot, and the test tells it in its log.
- The test also counts the later stamps of the branch `verdict-data`, with the rule of the Pages build (STAMP-PR). Thus no person commits a stamp.
- A stamp counts only for a snapshot with the same rows. With no such branch in the checkout, the committed stamps stay, and the log tells it.
- The field `core` of a snapshot names the core of its first run. It tells the source of the rows, and no measure reads it.

## How to land a finished run

One command writes each record that a full read changes. Start it on a branch, from the root:

1. `gh run download <run> -D <folder>`, with a new empty folder.
2. `node packages/site/scripts/snapshots-land.ts <folder>`

- A snapshot with the same rows gets the stamp of the run. A snapshot with a row that differs is new, with its record file.
- The command also writes the record of the route pairs (`claims.json`) and `queue.json`. It adds an empty change note, because `claims.json` is in the core package.
- It changes no file when a snapshot has no read or a later committed read. It also changes no file when the records do not give the new rows.
- Its report has each row that moved. Find the commit that moved the rows, and write the cause into [CATALOG.md](../CATALOG.md).
- When a label moves, the counts of the labels in the prose and the folder `key-split` can also be old. The tests of the site and of the core tell which.

## The branch `verdict-data`

The branch `verdict-data` holds the stamped snapshots of the newest full read that landed. The first landing makes the branch.

- `node packages/site/scripts/verdict-land.ts <stamps> <tree> <run>` prepares a landing. It refuses a read with a missing stamp, and a read that is not later than the branch.
- The site build starts `verdict-overlay.ts` before it reads the snapshots. That script takes only the stamps from the branch. The rows always come from this folder.
- A snapshot whose rows changed after the read keeps its committed stamp. Thus a pull request with new rows does not get the stamp of the old rows.
- With no branch, the committed stamps stay. The freshness gate then reads their age, and it fails after 14 days.

## The rule

Each item that changes a strategy, a measure, a verdict or a corpus commits its new snapshots in the same pull request. The site then shows the new verdicts after the merge.

An item that screens an idea also starts `pnpm queue` and commits `docs/research/queue.json` in the same pull request.

## The full rows

The folder [`all/`](all/) holds the rows of each strategy of the 15 screens of the page, 1,500 rows. Each file has the run and the commit of its snapshot.

In the 6 files of `router` and `plugs`, the rows of the opt-in strategies come from an older run than the header tells. The folder `records` also keeps the records of these runs.

## The opt-in strategies

The folder [`opt-in/`](opt-in/) holds the verdicts of the opt-in routers that a build took from the queue. Each file has the form of a snapshot, with the rows of those routers only.

- Only the measured gain of `pnpm queue` reads these files. The results page does not read them.
- Make the file with `--snapshot`, then keep only the rows of the opt-in routers.

## The local screens

The folder [`local/`](local/) holds the verdicts of screens on one computer, with no run of the workflow `Screen`. They read quality only. A quality measure does not depend on the machine, so its value is the same as in CI.

- The proof: on 2026-12-25, a local screen gave the same 616 values as the CI runs 51578020595 and 51251303323, bit for bit.
- A local screen gives no verdict on time. The guards have no time measure.
- The name of a file is `<set>-<guards>.json`. The guards are the step, `room` for the room strategies, or `links` for the level strategies. A second snapshot of the same guards has one more word, from the option `--part`. For example, `<set>-router-rules.json` has `rules`, the rule files of the elastic band and the energy, the image losses and `attraction`. The other rule files are in `<set>-router.json`.
- A room strategy runs in a screen as a whole strategy. A level strategy changes no route of an edge, so the guards of the router tell nothing about it. The guards `links` read the links between the levels.
- Its `run` is `local-<date>`, and its records are in `records/local-<date>-<set>-<guards>.jsonl.gz`, with the same extra word.
- A snapshot has the rows of the strategies of `--strategies` only.
- `pnpm queue` reads the rows for the ideas of the same step. The results page does not read them.

To make one, start these commands in `packages/core`:

1. `node scripts/screen.ts --set screen-v1 --step group --out <screen.jsonl>`
2. `node scripts/screen-verdict.ts <screen.jsonl> --local --strategies kd,cut --snapshot`
3. `node scripts/verdict-records.ts <screen.jsonl> --for <snapshot>`

Add `--guards room` to step 2 for a room strategy, and `--guards links` for a level strategy.

## The remeasures

The folder [`remeasure/`](remeasure/) holds the record `remeasure.json` of each run of the workflow `Remeasure`. Each record has the 5 jobs, their A/A floors and their CPU models.

- `h3.json` is run 41369331158. `portfolio-speed.json` is run 41455276356, in mode `fresh`. `route-scale.json` is run 41382862417.
- The results page does not read these files. The [roadmap](../../ROADMAP.md) gives the verdicts.

## The atlas

The folder [`../atlas/`](../atlas/) holds one weekly record of the leader of each region of these snapshots. Its [README](../atlas/README.md) tells the format and how to write the next record.

## The benchmark snapshot

The folder [`../bench/`](../bench/) holds `bench.json` and `bench-meta.json` of one run of the workflow `Bench`. The Pages build copies them into the site and does not start the benchmark. To make a new snapshot, download the artifact `bench-<sha>` of a finished run on `main`. Then write its rows into `bench.json`, one row on each line, and its run, commit and date into `bench-meta.json`.

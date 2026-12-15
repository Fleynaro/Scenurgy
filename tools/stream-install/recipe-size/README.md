# Sealed recipe accounting: one traversal less

Experiment only. This directory cannot change normal generation. A is the unmodified `a3ac8af56739595dfd8b10547f0e4aec7260f53e` city and gateway. B is a disposable copy of exactly that source with [one checked overlay](candidate.patch). No changes to routes, crops, workers, quality, seed, geometry, material, admission limits, dispatch or ordering.

## Reproduce

Use Linux with readable procfs/schedstat, GNU patch, Git, Bash and Node **22.16.0**, with installed workspace dependencies and the base commit present. Use a quiet system. From the root of the experiment checkout:

```sh
dir=tools/stream-install/recipe-size
out=$(mktemp -d)
bash "$dir/replay.sh" "$out/near" near
bash "$dir/replay.sh" "$out/route" route
bash "$dir/replay.sh" "$out/profile" profile
```

Each stage needs a fresh, nonexistent output directory. The runner archives exact source per trial, applies B only under a temporary directory with zero patch fuzz and verifies all six resulting files by SHA-256. Workspace links point at the disposable source. Diagnostic replay uses [the stock gateway witness](../overlap/) for both arms. The trial marker always starts with A so it **forbids** early owners. Archive only the checked summaries; replay also leaves raw per-page observations in the requested output directories.

For independent contract tests, in a separate disposable checkout of the above base with the same dependencies installed, set `dir` to the absolute path of this experiment folder, then:

```sh
patch --batch -F0 -p1 < "$dir/candidate.patch"
sha256sum -c "$dir/candidate.sha256"
node_modules/.bin/vitest run --maxWorkers=1 --minWorkers=1 \
  tests/unit/sealed-recipe-size.test.ts tests/unit/contracts.test.ts \
  tests/property/contracts.test.ts tests/integration/assets/streetscape.test.ts
```

## Why the byte charge can be exact

The stock streetscape preparation path walks the unsigned recipe, hashes a domain-tagged clone, then walks the sealed clone again just to compare encoded size with a byte lease. B retains the first walk, private structured clone, Web Crypto SHA-256, lease check and independent build validation. It changes only the source of that final count. The companion helpers leave existing callers' signatures intact. No cross-object cache or trust in the caller's immutability.

* The measured preimage is UTF-8 of canonical `["scenurgy.recipe.v1",recipe]`. Its ASCII wrapper costs exactly 23 bytes. For a nonempty ordinary V1 record without a digest, inserting one sorted `,"digest":"<64 lowercase hex>"` field costs 76 bytes. Hence the sealed byte charge is preimage bytes − 23 + 76. Sorting changes position but not size. Unicode, escapes and lone surrogates were already measured in the actual hash buffer.
* The fast path requires the exact eight own settings-envelope fields, the V1 tag, a standard prototype, root field budget and 64-digit lowercase digest. A hash preimage accepted the array and domain (two additional nodes), while the resulting root adds only a digest (one node); nested depths do not increase. On an unfamiliar field set, existing digest, version change or sealed byte overflow, the original canonical walk runs, retaining its exact error and pointer.
* The tests include reordered and renamed fields, extra keys and nested aliases, Unicode and escaped scalars, mutation after invocation, rejected getters, cycles, nonfinite values, exact 3 MiB and overflow boundaries, plus a real fence operation with a one-byte lease difference, bad signature and a freshly signed but non-reproducible construction.

## Measurement boundaries

Hillside homes 909; Single/Mid, horizon off, 15:00. The central jobs follow (−2,0), (−1,0), (0,0), (0,−1), (1,−1), always on worker one. Two worker threads and 33 jobs including dependent owner crops, zero cache hits. [Timed replay](route.json) measures four fresh processes in ABBA order without per-buffer hashing or profiling. Centre service spans worker entry through preparation for post; gateway wall also includes the owner tail. Cold wall includes startup. CPU there is user plus system time for the process, not wall time. PSS is sampled at 150 ms intervals and at window boundaries; RSS is the process high water mark. Idle PSS is a final sample after 400 ms. Quantiles are nearest ranks over only four warm pages per trial: p95 is just the worst page.

[Separate probes](profile.json) use [the centre CPU observer](../centre-cpu/) with the same order of page requests, full post-assembly fingerprints, and coarse cumulative JS-thread scheduler counters; compare only aggregates. These numbers include observer overhead and omit CPU on other threads. [Independent Near replay](near.json) checks both arms against all 18 archived signed-address fingerprints at three densities, including 2,340 instances, 122 fences and 134,778,540 bytes. No extra owners, errors or dropped objects. No browser render or frame-rate measurements here.

## Verdict: do not promote

Shared Linux host, Node 22.16.0; timed ABBA 05:55:30–05:56:17 UTC, separate probes to 05:56:41. Serial trials, no intentional competing jobs; 1-minute load average 4.16 at start to 2.89 after probes. Cold start and process CPU varied significantly across repeats. Two pairs on one route are a screening test, not proof of universal performance.

| Trial | Cold wall ms | Warm centre sum ms | Warm gateway sum ms | Warm gateway p50 / max ms | Warm CPU ms | Peak PSS / RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A1 | 3253.57 | 3414.23 | 5122.95 | 1317.07 / 1832.04 | 10870.23 | 332.89 / 333.10 |
| B1 | 3141.58 | 3512.42 | 5370.36 | 1415.34 / 1729.60 | 11712.82 | 331.52 / 331.66 |
| B2 | 4353.03 | 3317.39 | 5734.00 | 1297.92 / 1745.67 | 13728.94 | 323.86 / 323.79 |
| A2 | 3824.09 | 3392.86 | 5309.05 | 1435.19 / 1773.76 | 12119.88 | 326.49 / 326.44 |

B removed all 44 sealed serialization passes in the four warm centres (1,174,055 UTF-16 units). All other canonical shape counts and lengths, provider counts, five full assembled fingerprints, and ordered packet claims matched. The instrumented pair had lower warm canonical CPU (868.6 → 744.6 ms) and centre thread CPU (3301.9 → 3029.4 ms), but higher cold thread CPU (1443.6 → 1706.6 ms). Those are **separate, single diagnostic observations**, not a substitute for the uninstrumented paired gate.

In the actual timed pairs the four-centre sum changed in opposite directions. The largest warm gateway interval fell in both pairs, but total warm gateway time and process CPU rose in both. The owner tail after the centre response grew from 1660.73 to 1809.12 ms and 1871.09 to 2377.45 ms; that is an observation, not proof of causation. Neither the smaller PSS samples nor the reduced traversal count justifies deploying this variant. No Chromium trial was run for it.

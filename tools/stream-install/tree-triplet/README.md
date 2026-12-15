# One private tree raster per three-tier reservation

An apply-only experiment on urban source `4926c14144b7ad8134206b82403d766071e5f3c4`, tree `9ec0363ef1321e86c515d95df55518bca99d9412`. Neither the application nor the viewer defaults change on this branch. The [patch](candidate.patch) is applied only to disposable B copies; it contains neither the earlier width shortcut nor any worker/gateway change.

## Why test this

The [owner census](../owner-census/) found trees where excluding the Far representation would move an admitted X/Z bound. Omitting that tier, guessing from the trunk radius, or reusing one mesh is not equivalent. But reservation is sequential: the built-in branching-tree provider gets the same request with only the detail level changed, revalidates the numeric specimen and builds fresh geometry each time. `treeModel` then calls `treeAtlas` with the validated specimen and a constant 256px side. That function depends on numeric morphology and deterministic noise, not the geometry or level. Page-local image interning happens **after** all three rasterizations. This is the reason for repeated work, independent of the hash observations.

B registers an optional private producer scope on the internal registry. Only the exact installed tree provider receives it; replacing its ID is insufficient. Non-variable stock, plain requests and third-party providers keep their original path. The scope lasts for a single `reserve` invocation, not across keys, operations, pages, jobs or workers. It compares **all** fields of each independently checked, frozen Growth vector with `Object.is`. Any mismatch clears the private source and falls back to ordinary rasterization for that and all following requests. No rounding or image-key approximation.

The first two matching calls receive fresh copies of the private raster. The final call relinquishes the original after dropping the private reference. The complete triplet therefore has three independent backing buffers, just as before. The first projection can temporarily have a **second** 256 KiB image alive, including on an early rejection. No additional reference escapes a failed scope. This is not a packet-byte saving. All geometry, surfaces, UVs, normals, bounds, pivot, aggregate per-tier charges, admission, cancellation, and worker transfer policies remain in place. The exported `treeModel` call signature is unchanged.

## Reproduce

Use Linux with procfs, Bash, GNU patch/coreutils, Git, Node **22.16.0** and installed workspace dependencies. The source commit must be locally available; `SOURCE_COMMIT` is accepted only for an identical Git tree. All output paths must be new. Do not run other heavy work during `route`.

```sh
dir=tools/stream-install/tree-triplet
out=$(mktemp -d)
for mode in local proof near far route; do
  bash "$dir/replay.sh" "$out/$mode" "$mode" || break
done
```

The [runner](replay.sh) boots fresh archives and verifies all patched source files before building each B trial. No archived compile caches, output files, credentials, GPU or browser are required. The [checker](check.mjs) rejects mismatched source/tree, inventory, bytes and ordered fingerprints. Each run writes a checked summary plus its local raw records.

* [Local isolation](local.json): 39 editable shapes, three projection orders and 117 full-model fingerprints against ordinary independent projections. Includes bark only, subpixel needles, blossoms and seeded hybrids. Mutating and transferring a result early must not alter its siblings. Three mismatches test the conservative fallback: different seed, no leaves and height alone (possibly unchanged image). The instrumented raster counter runs **only** in this local test, checking one raster per matching group, ordinary calls after the third and all three calls when the second recipe changes. The public resolver also checks the same union and anchor across tiers, width rejection, an aborted request and a replacement provider with the same ID.
* [Mid](proof.json): two fresh two-worker stock-policy replays of the same assembled frames. Hillside homes 909, Single / Mid at 15:00 without horizon; (−2,0) → (−1,0) → (0,0) → (0,−1) → (1,−1). Both match the [earlier same-tree control](../leaf-width/proof.json) on 33 jobs, five complete frames, 1,208 occurrences, 42,949,504 bytes, ordered hashes and owner inventory. No speculative owner, crop alteration or new page cache.
* [Near](near.json) and [Far](far.json): six signed addresses at densities 0.20, 0.48 and 0.84; compare admitted pages after channel preparation, copy, backing transfer and frame readback, with no issue, fallback or empty packet. Near: 18/18, 3,111 occurrences, 131,568,420 bytes combined and 12,410,826 bytes maximum. Far: 18/18, 2,272 occurrences, 58,290,298 bytes combined and 5,118,520 bytes maximum.
* On the patched source the seven targeted suites passed (23 tests), together with a scoped no-emit TypeScript and ESLint check of the five files listed in [candidate.sha256](candidate.sha256). The suites were `tests/integration/nature/tree-{grammar,growth,pigment}.test.ts`, `tests/integration/vector/{footprint,vegetation,resolver}.test.ts` and `tests/unit/vector-resolver.test.ts`, using Vitest with `--maxWorkers=1 --minWorkers=1`.

## Timed route

The separate [ABBA record](route.json) excludes per-buffer fingerprinting and raster counters. Every trial starts from a new process, uses the same two worker slots, tracks an initial cold window and four warm transitions, and checks the ordered addresses, counts and charges against the full proof. Centre service is worker entry to just before posting. Gateway wall includes external-owner delivery and coordination; the process CPU sum is not wall. A warm median averages the two central order statistics; nearest-rank p50 and p95 are also reported (with only four warm samples, p95 is the maximum). Condition medians average two trials; the percentage changes always mean B relative to the adjacent A, even in the reverse pair. Peak PSS is sampled from the Node process at 150 ms and window boundaries; RSS is its process high-water mark. Host-wide steal is the stolen fraction of CPU ticks between timestamps around each route process, not compensation for measured time.

| Metric | A1 | B1 | B2 | A2 | Median A | Median B | B1 vs A1 | B2 vs A2 | Gap (pp) |
|:--|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| Cold gateway (ms) | 3404.03 | 2853.04 | 3811.62 | 3306.00 | 3355.02 | 3332.33 | -16.19% | +15.29% | 31.48 |
| Warm centre sum (ms) | 3589.09 | 4310.39 | 3013.20 | 4099.96 | 3844.53 | 3661.80 | +20.10% | -26.51% | 46.61 |
| Warm gateway sum (ms) | 5386.45 | 6891.71 | 4875.01 | 5974.86 | 5680.66 | 5883.36 | +27.95% | -18.41% | 46.36 |
| Warm gateway median (ms) | 1421.00 | 1714.34 | 1298.08 | 1711.56 | 1566.28 | 1506.21 | +20.64% | -24.16% | 44.80 |
| Warm gateway p95 (ms) | 1947.89 | 2297.49 | 1611.07 | 1907.34 | 1927.62 | 1954.28 | +17.95% | -15.53% | 33.48 |
| Warm process CPU (ms) | 11649.67 | 16115.80 | 11141.23 | 12883.73 | 12266.70 | 13628.52 | +38.34% | -13.52% | 51.86 |
| Peak RSS (MiB) | 334.78 | 332.06 | 333.42 | 334.48 | 334.63 | 332.74 | -0.81% | -0.32% | 0.49 |
| Peak PSS (MiB) | 334.74 | 332.03 | 333.29 | 334.11 | 334.43 | 332.66 | -0.81% | -0.25% | 0.56 |

**Do not promote.** Despite the local reduction in rasterization, the two warm gateway sums disagree in direction by 46.36 percentage points. The median warm gateway sum and the median warm CPU sum are both higher in B; the small max RSS difference (334.78 vs 333.42 MiB) does not make this a win. Even the cold comparison changes sign. Host CPU steal in trial order was 6.17%, 9.05%, 7.45%, 7.32%; there are only two trials per arm. Neither a whole-route gain nor a reliable regression can be inferred. No browser follow-up was run. The p95 contrast was recomputed from the same four raw records after correcting the analyser's field name to `warmP95`; no test run was replaced.

These are software worker and gateway diagnostics, **not** camera hold, first-visible latency, renderer memory, FPS or mobile performance. No default or deployment follows from a generator microbenchmark.

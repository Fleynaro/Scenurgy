# UTF-8 prefix admission: isolated one-writer experiment

**Candidate for a browser test, not a deployment.** This directory changes no production source. Only [candidate.patch](candidate.patch) contains a possible runtime change plus two unit tests. Apply it with `patch -F0 --batch -p1` in a **disposable checkout of the recorded world pin** (zero-context diff, see [candidate.sha256](candidate.sha256)). Never apply by fuzzy match. Do not mix it with the recipe-size, ASCII, tree, material or prefetch experiments.

## Why this is a different experiment

[Attribution on this pin](../centre-split/) put 1,052 of 6,864 post-boot central V8 samples in encoding under `CanonicalWriter.append`. That code allocates a temporary encoded array for a single comma as well as for each serialized key, primitive or delimiter. The previous recipe-size approach **removed a complete walk** of one sealed recipe using a schema-specific length derivation. This candidate removes **no walks**. It neither classifies ASCII nor reuses an earlier admission decision across calls. It does not assume that object inputs, descriptors or keys stay immutable across two calls.

Only the private writer for one synchronous call changes. The raw decoder, canonical result, final hash input, field ordering, data descriptor checks, first-failure paths, node/depth limits, crypto, material and geometry all stay on their original paths. No shared memo, no new public API, no change in worker policy.

## Byte invariant

1. For any serialized JS string of length *u* measured in UTF-16 units, its UTF-8 size is between *u* and *3u*. A valid astral pair takes four bytes for two units. The encoder replaces a lone surrogate with U+FFFD (three bytes); a JSON-escaped lone surrogate is already six ASCII characters before charging.
2. The writer starts with a conservative upper bound on the individually encoded fragments in its private array. Append reserves 3 × length only if the reservation is guaranteed to fit in the current budget. A raw string or key checks its lower bound (one byte per unit) before allocating its quoted form, just as before. The code compares by division **before** multiplying, so the stored bound never exceeds the validated safe integer. The only state read by the caller is the original, unmodified joined string, never this provisional number.
3. At the first uncertain test the writer replaces its bound with the exact charge of previously accepted fragments, once. Each fragment is encoded separately: even an artificial split pair would be treated as two lone surrogates, never joined into a smaller sequence. The pending check and every subsequent one use exact counts, with the original early rejection for overlong UTF-16 inputs. Nothing failed earlier because each accepted prefix had an upper bound no larger than that step's budget. There can be no second switch, retry, replay of property reads or cross-request state after failure.
4. For slack budgets, no fragment needs a temporary UTF-8 array. For tight budgets the same fragments can all require encoding plus one replay of already buffered string references, so this particular case could be slower. The full digest, when requested, still encodes the unchanged canonical result exactly once.

## Reproduce

From the checkout containing this directory and its sibling tools, with Linux procfs, Bash, Git, GNU patch, Node **22.16.0** and installed workspace dependencies. The source object `52c3e2f89e6d8570aa42b0c9630760afb3dd0e04` must be available locally. Optional `SOURCE_COMMIT` must have tree `c40a69f40c013bfcc071a242bb155529d77604f2`. The [runner](replay.sh) checks the tree and bundle hashes; it makes private source copies, not changes to the checkout.

```sh
p=tools/stream-install/byte-bound
out=$(mktemp -d)
bash "$p/differential.sh" > "$out/cases.json"
bash "$p/replay.sh" "$out/runs" build
bash "$p/replay.sh" "$out/runs" profile
bash "$p/replay.sh" "$out/runs" near
bash "$p/replay.sh" "$out/runs" route
```

[Explicit differential](differential.mjs) exposes the private writers and counts encoder calls only in two tiny isolated test bundles, not the worker benchmarks. [Cases](cases.json): 222 documents, 14,491 byte-budget probes, 255 invalid-form or policy probes, 666 independent SHA-256 comparisons, and 68 synthetic internal fragment probes including a high and low surrogate in distinct fragments. Checks cover exact fault codes, messages, candidates and JSON pointers, getter rejection, malformed graphs, a changing policy, repeated calls after failure, one-MiB edges and maximum safe policy. The 62-byte case needs 20 fragment conversions on stock, zero with a generous candidate budget, and the same 20 at its exact limit. This is a count test, not a timing.

The candidate passed scoped TypeScript and ESLint and 40 Vitest cases (four files). The runtime comparator does not rely on an application-level test export. On a disposable, dependency-installed copy of the recorded world after applying the patch, the regression suites can be run via:

```sh
node_modules/.bin/vitest run --maxWorkers=1 --minWorkers=1 \
  tests/unit/canonical-bound.test.ts tests/unit/contracts.test.ts \
  tests/property/contracts.test.ts tests/integration/assets/streetscape.test.ts
```

## Matched replay

Two workers, Hillside homes 909, Single / Mid / 15:00 / no horizon. The same signed centres, covers, dependencies and admission as stock, no provisional owners. Five windows (−2,0) → (−1,0) → (0,0) → (0,−1) → (1,−1); 33 jobs including 28 owner crops. The first window is cold. The other four are sequential continuations in that same process. [Checks](check.mjs) verify indices, centre and owner payload sizes, counts and order against this revision. Five complete window hashes including typed-array contents are compared **only** in the separate [proof runs](profile.json) with thread hooks. These two runs are not wall-time comparisons.

All five complete Mid window fingerprints matched on A and B, with 1,208 instances and 42,949,504 bytes including owner crops. The [separate Near gate](near.json) also matched A and B on all 18 packets (densities 0.20, 0.48 and 0.84, six signed addresses each). After admission, structured clone, channel preparation and transfer, the payload fingerprints match across 3,111 instances, 122 fences, 131,568,420 bytes (largest packet 12,410,826), no issues.

**Affinity is not fixed.** The [proof run](profile.json) initially failed an additional internal-work equality assertion (684 vs 687 warm canonical calls, 7,368,466 vs 7,368,748 UTF-16 output units). The preceding (−1,0) window sent the (0,0) owner to slot 1 in A but slot 2 in B. The next (0,0) centre ran on slot 1 in both; it recorded 9 vs 12 native house builds, adding exactly three calls and 282 units in houses/other. This is consistent with worker-local warmth, not proof of a speed difference. The offline check now reports the changed native groups and requires a preceding affinity difference for any such discrepancy; resolved call counts, canonical counts and units for unchanged native groups, all five complete output hashes and every external admission check are still enforced. The two profile processes had 33.25% and 28.18% host steal. Use only as output witnesses, **not** performance evidence.

In both reports the `slots` array describes the workers assigned to crops in signed dependency order. A row `12121` means five jobs dispatched to workers 1, 2, 1, 2, 1. The full ordered set of `claims` is in the [pinned witness](../centre-split/summary.json). Centre jobs always use worker 1. Different slot strings can affect the *next* centre even when externally visible results are identical. No sorting, affinity forcing, scheduler override or discarded outlier is used.

The [timed A1/B1/B2/A2 runs](route.json) re-use the same immutable A/B bundles in fresh processes, without hashes, V8 sampling or CPU phase probes. Centre time is elapsed worker service. Gateway wall includes the centre plus its owners and host work. Process CPU includes both workers and the gateway; never sum these columns. PSS is sampled (150 ms, plus window edges); RSS is process high water. Idle PSS is after 400 ms without a new request, before disposal. P50/P95 use nearest-rank; P95 is the maximum with four observations. Host steal counts are machine-wide approximations, not per-thread measurements. This is a small cloud Node test, not browser flight holds or GPU FPS.

| Trial | Steal % | Cold centre / gateway ms | Warm centres ms | Warm gateway ms | Warm CPU ms | Centre P50 / P95 ms | Gateway P50 / P95 ms | RSS / sampled PSS / idle PSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A1 | 7.58 | 1,481.07 / 3,520.43 | 3,856.94 | 6,303.52 | 14,747.44 | 1,036.70 / 1,274.63 | 1,561.49 / 1,839.66 | 334.15 / 334.05 / 334.05 |
| B1 | 5.52 | 1,940.38 / 3,340.82 | 2,376.00 | 4,217.47 | 9,925.04 | 608.27 / 896.26 | 1,105.20 / 1,326.37 | 333.61 / 333.57 / 332.86 |
| B2 | 6.33 | 1,219.18 / 2,901.52 | 2,682.25 | 4,677.94 | 11,531.54 | 600.47 / 1,121.06 | 1,067.39 / 1,703.25 | 333.07 / 332.96 / 332.96 |
| A2 | 16.54 | 2,542.41 / 5,319.52 | 5,698.87 | 9,224.59 | 22,864.76 | 1,072.94 / 2,011.59 | 2,322.42 / 2,911.15 | 329.67 / 329.40 / 329.03 |

### Readout

* A1 → B1: four-centre sum −38.4%, gateway wall −33.1%, process CPU −32.7%, peak RSS −0.54 MiB. The first three post-boot centres had matching **preceding** crop assignments (2,820.24 → 1,767.73 ms); the last one did not. The cold centre took **459.31 ms longer**, even though cold full gateway wall fell by 179.61 ms.
* B2 then A2: directionally lower centre and gateway wall for B2 but host steal differed by over ten percentage points, only the first post-boot centre had matching preceding crop assignments, and B2 sampled PSS was 3.56 MiB higher. Do not pool with pair 1 or report a causal percentage.
* The first pair warrants two browser pairs on this pin. Do not switch a default without the exact same signed path, output and visibility checks, a lower actual guard cost, no systematic cold start, input or memory regression, and adequate control of noise.

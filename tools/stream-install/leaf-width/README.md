# Tree spray raster: conservative width rejection

This is an isolated experiment, **not** an active renderer or loader change. All runs start at urban source `4926c14144b7ad8134206b82403d766071e5f3c4` (tree `9ec0363ef1321e86c515d95df55518bca99d9412`). The B copy receives only [six added lines](candidate.patch) in the tree atlas rasterizer. There is no previous recipe, speculative owner, material or streaming patch.

The existing sweep bounds a rotated leaf by an axis-aligned box. It already checks the longitudinal coordinate `t ∈ [0,1]`. Inside that interval, `4t(1−t) = 1−(2t−1)² ≤ 1`. The editor admits a positive point exponent and a non-negative lobing factor whose modulation cannot increase the radius. The normalized transverse distance beyond one is therefore outside the leaf even at its broadest point. B skips the power and sine only for blade pixels more than `1e−10` beyond full width; the deliberately conservative margin leaves almost-on-edge samples to the original exact test. No width quantization, sample, twig sweep, shape control or seed change. This proof is scoped to admitted growth controls.

## Reproduction

Use Linux with procfs, Bash, Git, GNU patch, coreutils, Node **22.16.0** and installed workspace dependencies. Run from an experiment checkout with the above commit present. The script also accepts a locally available `SOURCE_COMMIT` if and only if its Git tree matches exactly. Each trial is a one-use archive. Nothing modifies the checkout. No browser or GPU is required.

```sh
dir=tools/stream-install/leaf-width
out=$(mktemp -d)
bash "$dir/replay.sh" "$out/leaf" leaf
bash "$dir/coverage.sh" "$out/coverage"
bash "$dir/replay.sh" "$out/proof" proof
bash "$dir/replay.sh" "$out/near" near
# Keep all other heavy jobs off the machine for this last command:
bash "$dir/replay.sh" "$out/route" route
```

Each runner writes raw records and a checked summary in the specified new directory. The helper reuses only the [stock gateway harness](../overlap/). Both arms forbid speculative dispatch. The check uses the pinned tree, the SHA-256 of the one altered file, two workers, expected centre slot and page sequence, ordered owner claims, exact covers and cache policy. The timed arm checks geometry-independent inventories against [the proof](proof.json); the expensive per-buffer hashes run separately.

## Fidelity gates

* [Atlas and geometry](leaf.json): all 22 installed presets, five edge cases (bare, subpixel needle, heavy blossom, broad and narrow fronds), and 12 seeded hybrids. A and B agree on all 78 base RGBA maps (256 and 512; 51,118,080 bytes), alpha planes, silhouettes at the stock 0.34 cutoff, and 195 mesh records with normals and UVs across five LODs. The check detaches and transfers each buffer. It also compares 663 box-filtered reference mip levels. These are deterministic CPU checks, **not** readbacks of driver-generated mips. This builder has no separate normal-map mip chain. The client requests trilinear mip generation from the base texture.
* [Coverage](coverage.json): a separate, counter-instrumented replay checks the same 39 shapes and asserts identical image and geometry fingerprints to the counter-free run. These are counts of candidate blade samples that reach the nonlinear contour, not elapsed time or the number of visible pixels.
* [Warm route](proof.json): five stock gateway windows on Hillside homes 909, exterior Single/Mid, 15:00, no horizon, centres (−2,0) → (−1,0) → (0,0) → (0,−1) → (1,−1). Both arms have 33 jobs, 1,208 occurrences, 42,949,504 bytes and matching ordered assembled fingerprints. No speculative owner, crop change or cache hit.
* [Near](near.json): six signed page addresses at densities 0.20, 0.48 and 0.84. Both arms agree on all 18 complete post-transfer inventories, 3,111 occurrences and 131,568,420 bytes with no issues. The largest packet was 12,410,826 bytes.

## How to read the route gate

[ABBA](route.json) uses fresh processes and identical uninstrumented source apart from the candidate. Exclude the first, cold window from warm sums. Centre service is worker entry to just before posting; gateway wall includes dependent owner crops and coordination. Process CPU sums user and system CPU over the warm windows, not elapsed time. PSS samples at 150 ms and page boundaries; RSS uses the process high water counter, with an idle PSS sample after 400 ms. Quantiles are nearest ranks: with only four warm windows the p95 is simply the maximum. These timings are not screen visibility, camera hold, GPU or frame rate.

## Verdict: no promotion

The width bound removed 3,212,268 of 4,877,098 nonlinear contour evaluations at 256 (65.9%) and 10,751,872 of 17,400,511 at 512 (61.8%) on the **fixture set**. It did not demonstrate a full-page win. The absolute warm sums, rather than the number of contour tests, decide this gate.

| Trial | Cold wall ms | Warm centre sum ms | Warm gateway sum ms | Warm gateway p50 / max ms | Warm CPU ms | Peak PSS / RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A1 | 3468.40 | 3221.26 | 5030.72 | 1322.48 / 1597.53 | 10941.85 | 337.15 / 337.34 |
| B1 | 2911.52 | 5511.85 | 9284.73 | 2311.04 / 2988.08 | 22314.09 | 337.47 / 337.22 |
| B2 | 3414.34 | 3921.28 | 6017.48 | 1551.05 / 1830.90 | 13621.02 | 333.87 / 334.57 |
| A2 | 2970.91 | 3846.28 | 5976.77 | 1354.77 / 2095.71 | 12923.50 | 334.58 / 334.63 |

Shared Linux VM, 06:05:30–06:06:23 UTC. Other local heavy jobs were paused. Even so, the hypervisor withheld CPU: Linux aggregate `/proc/stat` showed 4,087 steal ticks out of 48,801 total ticks across the batch and 1,652 of 9,968 during a sub-interval around warm B1 (06:05:49–06:05:59). These are VM-wide observations, not worker-specific charges. Treat the first pair as **confounded**; no slowdown factor is attributed to the patch. Reversing order left B2 close to A2 (+40.71 ms over four warm gateway windows) without a warm centre or CPU improvement. The baseline itself varied by 946.05 ms over the same four windows. No browser trial and no production change.

Scoped TypeScript and ESLint checks passed on the candidate. Four single-worker Vitest suites passed (12 tests). To repeat those tests, apply the overlay in an isolated checkout of the base commit with workspace dependencies installed. Set `dir` to the absolute path of this experiment folder:

```sh
patch --batch -F0 -p1 < "$dir/candidate.patch"
sha256sum -c "$dir/candidate.sha256"
node_modules/.bin/vitest run --maxWorkers=1 --minWorkers=1 \
  tests/integration/nature/tree-{grammar,growth,pigment}.test.ts \
  tests/integration/vector/vegetation.test.ts
```

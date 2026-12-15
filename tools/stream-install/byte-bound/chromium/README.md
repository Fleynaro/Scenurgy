# Prefix accounting: held-out browser checks

**Two shorter guarded flights, but not cleared for rollout: input and initial readiness are not consistently better.** The application is unchanged. Both Chromium 134.0.6998.35 / SwiftShader test builds use the ordinary gateway, admission, two-worker dispatch, PBR path and visibility barrier. Only B applies the [isolated writer patch](../candidate.patch) in its temporary checkout; the shared contracts module is linked into **both** the worker and app, not a worker-only replacement. There is no per-trial scheduler flag. The exact gamepad fixture is read from the same pinned checkout before Playwright navigates. These results must not be combined with the Node replay or an older city, GPU or ordinal.

## Reproduce

Start at this directory's repository root. Use a Linux host with procfs, Bash, Python 3 with assertions, GNU patch, curl, Node 22.16.0, dependencies installed for the checkout and the Playwright Chromium 134.0.6998.35 build. Ensure the following Git objects are local:

* `52c3e2f89e6d8570aa42b0c9630760afb3dd0e04`: world/runtime. Override `SOURCE_COMMIT` only with an identical tree (`c40a69f40c013bfcc071a242bb155529d77604f2`).
* `f31d13fc4779b282b864c80ce9c86bc0015896b5`: six test-only observer files, patched by the same [passive clock observer](../../observe.patch) in both variants. Its old material flag is always off; this is what the probe argument A means. No early-owner, geometry, GPU preparation or preload experiments applied.

```sh
d=tools/stream-install/byte-bound/chromium
out=$(mktemp -d)
bash "$d/replay.sh" "$out/flight" build
bash "$d/replay.sh" "$out/flight" AB
# Run on the same host with no overlapping QA or compilation:
bash "$d/replay.sh" "$out/flight" BA
python3 "$d/segments.py" "$out/flight" > "$out/flight/segments.json"
```

[Runner](replay.sh) compiles each variant once. [Frozen bundle manifest](build.sha256) records the versions tested. Each invocation after build checks all bundle digests, uses a loopback-only server on port 5464 and launches a fresh browser per route. Nothing is rebuilt or pooled between the pairs. A fresh cold start is measured separately for each trial. The two browser windows are serialized for the control and candidate. An incomplete route is a failure, never a shorter sample.

[Offline review](review.py) checks the four real post-boot crossings, GL activation, six browser processes with the same five role counts (including two zygotes), complete worker reply identity (IDs, owner addresses, crop kind, counts), in-order lease events, fixed PNG SHA-256, windows and camera poses against the pinned [stock witness](../../centre-prefix/record.json). No previous timings are reused. The browser window hash is a compact inventory of semantics, transforms and mesh sizes, not a bitwise geometry proof. [Full Node fingerprints](../profile.json) and [Near packets](../near.json) are independent checks. Raw logs, clocks and uncompressed per-job data stay outside the source tree.

The initial preflight was rejected before page navigation: its minimal copy lacked the stock gamepad fixture. A standalone A smoke then covered all four boundaries, but the offline reader expected a per-capture hash manifest instead of the shared build manifest, so no B was launched. That capture was used only to check the reporting pipeline and is **excluded** from both pairs. The fixed runner restores the fixture, verifies manifests and defers offline processing until both sets of raw files have closed. Neither app nor worker was rebuilt.

## Track and definitions

* Hillside homes seed 909. Single, Mid geometry, HD materials, 15:00, no horizon or apron. Shift+D from Aerial → Fly. FOV 0.73 radians inherited from the Aerial preset. Viewport 900 × 620, initial canvas 900 × 409. Start (−186.2400, 73.8283, 84.4800) looking along (−0.081015, −0.954181, −0.288055). Each of the following centres is a signed, generated page, not a teleport: (−2,0) → (−1,0) → (0,0) → (0,−1) → (1,−1). The four fence views and final fixed 900 × 434 PNG digest are in [the record](browser.json).
* All elapsed times below are milliseconds. **Startup** times the Generate click through the first observed ready marker; it excludes initial browser navigation but includes dispatch, preparation, rendering and Playwright polling. Cold centre covers the initial worker's receive → start of postMessage, excluding queues. Warm centre is the sum of four subsequent services, not CPU time. **Hold** integrates clipped camera updates from the first constrained sample until unblocked or committed. It excludes the prior update's full duration; guard-to-commit is recorded separately. GPU-ready is the fence observation, not compositor scanout.
* Frame callback gaps use consecutive main render-loop starts, including callbacks which drew nothing. Render gaps are consecutive returns from `scene.render()`, whether or not the compositor has presented. Tick intervals are camera update deltas, including the first tick after the observer starts. These measure opportunities to service input, not physical key-to-photon latency. Each distribution includes its actual n, nearest-rank P50/P95/P99 and maximum. Four holds make P95 the maximum, not a population estimate.
* PSS is synchronous Linux proportional resident memory for the Chromium process tree **from the first ready marker through the fourth GPU notification**. It is not VRAM, Node memory or a boot high-water mark. Role breakdowns are at the same observed peak. Host-wide steal is an indicator of potential contention. Crop slot strings follow the [same convention](../README.md) as the Node witness.

## Results, in execution order

Both pairs finished four of four crossings with 33 worker replies per flight and the same endpoint digest `2f6025a4abb33ed3d2b154ed3f9738eac6959d31976a28806aaac17119fb8199`. Each ran in a quiet project slot; the shared host still had substantial steal time. Compare A1 → B1 and A2 → B2 separately.

| Run | Host steal % | Startup | Cold centre | Warm centres | Hold sum | Hold P50 / max | Peak PSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| A1 | 23.84 | 9734 | 3040.0 | 7471.9 | 13541.3 | 3012.6 / 5375.8 | 780.5 |
| B1 | 25.86 | 10905 | 1276.9 | 3651.4 | 8812.6 | 1698.8 / 2976.6 | 742.1 |
| B2 | 16.34 | 7957 | 1119.3 | 2954.1 | 6760.0 | 1710.7 / 1865.8 | 801.1 |
| A2 | 22.10 | 11920 | 2772.5 | 6325.9 | 12042.1 | 2373.7 / 4555.8 | 814.0 |

| Run | Camera ticks n / P95 / max | Frame callbacks n / P95 / max | Render returns n / P95 / max |
|---|---:|---:|---:|
| A1 | 588 / 424.1 / 1705.4 | 587 / 425.6 / 1710.6 | 46 / 2645.2 / 4550.7 |
| B1 | 368 / 705.7 / 1925.1 | 367 / 705.7 / 1925.1 | 46 / 1913.6 / 2322.0 |
| B2 | 284 / 540.1 / 1155.6 | 283 / 539.8 / 1152.0 | 46 / 1276.1 / 1468.1 |
| A2 | 543 / 472.3 / 1408.8 | 542 / 472.5 / 1408.4 | 46 / 1971.8 / 3811.8 |

### Same-leg response checks

[Offline partition](segments.py) pairs every camera tick with the enclosing render callback, and every completed draw with its callback. Each crossing ends at the callback containing the lease commit. Gaps stay whole and are attributed by their **ending** callback, not proportionally by time. Approach includes the first clipped update because its delta is the interval before blocking. Guard covers subsequent updates through the swap callback, even if its final tick is logged a few milliseconds after the commit. A draw gap can span both states; do not read the draw breakdown as GPU cost within one phase.

[Per-leg distributions](segments.json) cover all samples and verify that reaggregation reproduces the overall numbers. These are a post-hoc diagnostic of the different sample counts above, not a replacement metric.

| Run | Approach ticks n / P95 / max | Guard ticks n / P95 / max | Approach callbacks n / P95 / max | Guard callbacks n / P95 / max |
|---|---:|---:|---:|---:|
| A1 | 40 / 1383.0 / 1705.4 | 548 / 30.2 / 1020.1 | 39 / 1649.5 / 1710.6 | 548 / 26.9 / 1020.0 |
| B1 | 40 / 1600.1 / 1925.1 | 328 / 41.7 / 672.8 | 39 / 1603.4 / 1925.1 | 328 / 43.3 / 675.6 |
| B2 | 39 / 909.1 / 1155.6 | 245 / 30.7 / 472.3 | 38 / 912.5 / 1152.0 | 245 / 28.6 / 473.3 |
| A2 | 40 / 1148.4 / 1408.8 | 503 / 29.4 / 747.4 | 39 / 1163.6 / 1408.4 | 503 / 26.2 / 747.4 |

The approach to (0,0) had the largest camera gap in all four trials with exactly 15 approach ticks each time. Its max went from 1705.4 to 1925.1 in pair 1 and from 1408.8 to 1155.6 in pair 2. The short diagonal into (1,−1) has only two approach samples per run. Do not infer a percentile trend from that leg.

## Decision

* All four holds were shorter for B in each pair (sum −34.9% and −43.9%; worst −44.6% and −59.0%). Flight start → fourth GPU-ready also fell, by 9.1% and 29.2%. Warm centre service fell 51.1% and 53.3%. This is an observed route result, not an isolated CPU estimate. Each pair started with the same crop slots (`121111`) but assignments diverged among the first post-boot crops (`12121` vs `12112`); only the first warm centre inherits identical assignment history. Its own service fell from 1889.4 to 1092.6 and 2149.8 to 883.4. The larger host steal difference in the reverse pair favoured B.
* The earlier Node cold-centre increase is **not** reproduced by the browser worker service (−58.0% and −59.6%). But first ready took 12.0% longer in pair 1 and 33.2% less in pair 2. Initial gateway service fell in both (4832.8 → 2966.9; 3750.6 → 2065.0). The startup remainder outside this request was 4901.2 → 7938.1 and 8169.4 → 5892.0. The current clocks do not assign this remainder to shaders, UI or scheduling. The lower sampled PSS is not a peak bound during startup.
* Shorter holds remove many short camera ticks. Overall camera P95 gets worse both times, despite lower render-return P95 and an almost unchanged number of moving ticks. Even after partitioning, guard tick P95 is higher in both pairs and the approach maximum increases in pair 1. No claim of improved responsiveness or hardware frame rate. Before switching the default, isolate Generate → ready outside the gateway and repeat the matched (0,0) approach on a low-contention GPU host. Keep this candidate in the apply-only archive.

# Single-page flight: one bounded early request

[Tools](../README.md) · [Viewer policy](../../apps/client/generation/README.md) · [Flight tests](../../tests/unit/vector-editor-follow.test.ts) · [Gateway tests](../../tests/unit/vector-gateway.test.ts)

**Experiment only.** The same outdoor Single view without a horizon tries to prepare the next native page before reaching its edge. Only the earliest edge along the input ray is predicted. Two agreeing movement samples are required, within 24 steps and three quarters of a page. The next real step after publication can use the direction at the preceding seam, but only when straight. Stopping, reversing, teleporting or closing does not preserve stale heading. There is no chained dispatch at publication, additional visible window, widened guard or queue of predictions. The unchanged worker, ownership checks, byte budgets and presentation barrier still apply.

## Reproduce

Use a Linux checkout with full Git history, Node 22, Playwright Chromium, Python 3, GNU patch and procfs. The earlier observer commit must be present: fetch `experiment/stream-current-urban` if necessary. The [runner](browser.sh) stages pinned sources under a scratch directory. It does not check out or edit a Git branch. From the repository root:

```sh
npm ci
npx vitest run --maxWorkers=1 --minWorkers=1 tests/unit/vector-{editor-follow,gateway,pacing,streaming}.test.ts
out=$(mktemp -d)
bash tools/single-lead/browser.sh "$out" A2 C2 C3 A3
node tools/single-lead/compare-browser.mjs "$out" A2 C2 C3 A3
```

A uses unmodified city source `57a06b14cd5a78187db58f99d17c2fdfbbbc011a`. C overlays only the three client modules from `4ca6199b3a26a51eac9bc3008b2ed378e22fc028`. Both take the same diagnostics from `f31d13fc4779b282b864c80ce9c86bc0015896b5` with [additional passive timing](observe-workers.patch) at worker dispatch, response and the first constrained eye movement. Neither the previous canonical writer change nor atomic PBR is enabled.

Each run starts a fresh browser profile at Hillside homes, seed 909, Single, no horizon, Mid geometry, HD, 900 × 620. Aerial → Fly, hold Shift+D from (-2,0) through (-1,0), (0,0), (0,-1), (1,-1). [Comparison](compare-browser.mjs) rejects route, pose, seed, inventory, class, byte size, native/overlapping lease, owner reply, browser, process count, worker digest or final fixed-view PNG differences. Inventory is a structural signature, not a fresh hash of every vertex.

The earlier diagnostic pair C1/A1 is excluded. Its first three requests started early but the crossing at (114.1333,0) left only one free movement sample to the next seam at (128,-3.9). It exposed the need to retain **direction only** across a committed crossing. No pre-fix times are pooled with the revised treatment.

## What the timing does and does not measure

Aerial inherits a **0.73 rad** field of view into the flight camera. The actual origin is (-186.2400, 73.8087, 84.4800) m with gaze (-0.081015, -0.954181, -0.288055). The submitted handoffs have Y=73.8087 m and XZ=(-128,68.1), (0,32.1), (114.1333,0), (128,-3.9). The initial in-flight canvas is 900 × 409; the final off-clock Aerial PNG is 900 × 434 within the same 900 × 620 browser viewport. It is not an image of the composited seam in motion.

[Timing record](browser-summary.json), in execution order. Time is in ms, memory in MiB. Start is Generate → ready. Flight ends at the final nonblocking GPU signal, not compositor scanout. Holds accumulate constrained control samples up to release or the actual commit; the first step's incoming frame delta is not charged. P50 and p95 are nearest-rank diagnostics. With four transitions per row p95 equals the worst hold. Control tick intervals include time between updates on software GL, not the CPU cost of the input handler.

Peak PSS is a simultaneous snapshot of the six-process Chromium tree, sampled at roughly 250 ms from first ready to last GPU signal. Per-role attribution at the same peak is in the record. It excludes Node, does not include boot, and is not VRAM. Sampled JS heap is separate, not additive. First/peak/last one-minute Linux load averages describe a busy shared host, not utilization. Other renderer jobs were serialized around the pairs, but the host was not isolated.

| Run | Start | Flight | Holds | Hold p50 / p95 | Control p95 | Peak PSS | Peak JS | Host load first / peak / last |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A2 | 12627 | 41423 | 13630 | 3497 / 3912 | 448 | 755.8 | 88.6 | 9.23 / 11.55 / 11.02 |
| C2 | 11778 | 32390 | 8334 | 1484 / 3856 | 629 | 851.8 | 101.5 | 9.78 / 11.02 / 10.34 |
| C3 | 12811 | 43215 | 14029 | 2346 / 6382 | 661 | 753.9 | 103.5 | 8.48 / 10.11 / 10.11 |
| A3 | 11532 | 36398 | 13402 | 2362 / 6038 | 333 | 842.4 | 86.7 | 9.66 / 10.46 / 9.17 |

Lead is the first actual clipping event minus centre dispatch, not time saved. A negative number means the first request happened **after** contact. Guard → publish starts at the event rather than the next control sample, so it differs slightly from Holds. The following four columns partition this interval: wait for the complete incoming packet; stage geometry; drain/poll shaders; hand off a prepared lease. Each interval starts no earlier than the guard. The next table partitions only the residual gateway interval into waiting for dispatch, centre round trip, cropped owners and delivery.

| Run | Lead per crossing | Guard → publish | Gateway | Staging | Drain + warm | Publish |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| A2 | -0.7, -0.5, -0.5, -0.6 | 13633 | 9913 | 2020 | 1629 | 70 |
| C2 | 3642.9, 9723.2, 3850.7, 508.5 | 8334 | 3387 | 3786 | 1094 | 67 |
| C3 | 3490.3, 7818.2, 8100.3, 627.8 | 14031 | 6480 | 6209 | 1277 | 65 |
| A3 | -0.7, -0.6, -0.6, -0.4 | 13404 | 9205 | 3033 | 1068 | 98 |

Full gateway, staging and worker sums include work **before** the guard too. Slice wall counts time inside all measured pump calls, including drain/warm work. It is neither thread CPU nor directly subtractable from geometry staging. Worker sum adds overlapping worker-reported elapsed times; it is not flight duration.

| Run | Dispatch | Centre RTT | Owner tail | Delivery | Full gateway | Full staging | Slice wall | Worker sum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A2 | 2 | 8124 | 1788 | 0 | 9911 | 2020 | 1926 | 10558 |
| C2 | 0 | 2735 | 653 | 0 | 16745 | 8154 | 1882 | 12017 |
| C3 | 0 | 4795 | 1684 | 0 | 22224 | 10497 | 3335 | 16966 |
| A3 | 2 | 7647 | 1558 | 0 | 9197 | 3033 | 2390 | 9686 |

## Decision: do not roll out

The four runs produced 16 matching handoffs. The two worker slots completed 34 replies in each run including initial load. All five packet-cache counts were zero. The peak observed overlap was 21,469,630 bytes on both arms. The final fixed-pose PNG SHA-256 was `c0c1adba9a838a775c6d7e30e9ef219611cefac1b59b475f15e3b5709d51a1d8`.

C gained lead in all eight comparisons, but **earlier dispatch is not faster generation**. In pair 2, less pending gateway work at contact outweighed the increase in staging. In pair 3 the residual gateway improved by 2,725 ms but staging worsened by 3,176 ms, and the worst crossing took 6,382 ms. Even a successful lead on the short corner bought only 509–628 ms. Camera p95 and sampled JS heap increased in both pairs; peak process PSS and startup changed sign. There is no consistent end-to-end win.

In C2 the second incoming packet reached the client 3,018 ms before contact. The staging interval spanned 4,573 ms versus about 595 ms inside all pump calls. That suggests contention between active rendering, worker work and staged installation, not a continuously busy upload loop. This does **not** isolate a specific GPU or JavaScript cause. Next, separate worker-side completion from main-thread delivery, and measure idle time between bounded installation slices before changing prefetch distance. Results are limited to this one Single route on Chromium SwiftShader, not 3×3, the horizon path or the user's GPU.

# Fitted fences: canonical writer experiment

[Tools](../README.md) · [Canonical values](../../packages/contracts/values/README.md) · [Byte-limit regression](../../tests/unit/contracts-ascii.test.ts)

**Diagnostic branch only.** The candidate skips one temporary UTF-8 array per ASCII token. A non-ASCII code unit delegates the *whole serialized fragment* to the existing encoder. No change to geometry, materials, fitted pitch, surveyed slopes, semantic IDs, page admission or cache policy. In particular, differently sized fence spans are **not** interchangeable cache entries.

## Reproduce

Use a clean checkout of this experiment with full Git history (Node 22, tested on Linux). At the repository root:

```sh
npm ci
npx vitest run --maxWorkers=1 --minWorkers=1 tests/unit/contracts.test.ts tests/unit/contracts-ascii.test.ts tests/property/contracts.test.ts
node tools/fence-survey/run.mjs verify stock profile near route timing
```

[run.mjs](run.mjs) accepts any subset of those stages. It bundles both variants from the same checkout: A substitutes the unmodified writer from Git revision `57a06b14cd5a78187db58f99d17c2fdfbbbc011a`; B uses the checked-out writer. Both source hashes are pinned. No checkout, browser or service is started. It prints a fresh temporary directory for JSON evidence and removes generated bundles after successful runs.

- **verify/stock:** all 65,536 single UTF-16 code units, 169 key/value hash comparisons, 1,183 byte-limit rejections including fault path, then flat, turning and surveyed sloped/gated fences across all three LODs. Compare native builds, construction, joints and terrain fitting.
- **profile:** [39 recorded requests](misses.json) from a Hillside homes 909 trace on `d936649d` (four styles, 25 different fitted pitches). This is a fixed input list, **not** a timing comparison between world revisions. Replay the native provider after three warmups in A/B/B/A order. Inclusive stage timers overlap; do not add them. Hash each result outside its build timer.
- **near:** generate six pages at each density 0.20, 0.48 and 0.84, check raw admission and frame admission after channel preparation and transferable clone. Compare complete result fingerprints, including typed-array bytes.
- **route:** two actual generation workers in Node; Hillside homes 909, Mid, radius and horizon 0, hour 15. Start at (-2,0), then (-1,0), (0,0), (0,-1), (1,-1). Compare full instance fingerprints at each window. Hashing can affect following windows, so this is not the performance run.
- **timing:** same route B/A/A/B in fresh processes, no mesh hashing or traversal. Compare total bytes, owners and instance counts. Wall is gateway latency; process CPU covers all its threads; summed worker elapsed overlaps. RSS high-water marks are cumulative; final RSS and Linux PSS are sampled after 1.5 s idle. This does not measure the GPU, browser, or time blocked at a boundary.

## Recorded observations

Linux, Node 22, shared CPU. The miss builder alone spent much more time serializing recipe metadata than emitting geometry (663 canonical calls for 39 builds). The reverse micro pair A→B took 2,478→861 ms total, 1,852→536 ms in canonical encoding, and 112→50 ms emitting meshes. In the busier forward pair, total time also fell but individual p95 **rose** from 309 to 369 ms. No mesh, joint, construction, material or cache charge differences: 67,200 triangles and 3,221,568 bytes of logical charge. Near matched 18/18 pages, 2,309 instances including 140 fences; largest packet 13,837,492 bytes. The five Mid windows matched all 763 instance occurrences including 82 fences, with 6,890,302 / 8,347,174 / 12,028,098 / 10,351,614 / 10,835,322 bytes.

No-digest timing, in execution order. Startup is separate from the next four changes. RTT is for individual worker jobs across those four changes, including cropped owners. P95 and P99 are nearest-rank diagnostics on a small sample, **not** population tail estimates.

| Run | Startup ms | Four changes wall ms | Process CPU ms, changes | Summed worker ms, changes | Peak RSS MiB | Idle PSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| B1 | 4091 | 5844 | 9759 | 7014 | 407 | 371 |
| A1 | 3077 | 6466 | 10861 | 7228 | 391 | 385 |
| A2 | 4800 | 11303 | 17379 | 12906 | 385 | 380 |
| B2 | 5384 | 7890 | 11574 | 9548 | 380 | 355 |
| A3 | 3634 | 7875 | 12118 | 8758 | 396 | 390 |
| B3 | 2885 | 3992 | 7602 | 4605 | 367 | 363 |

First two pairs had concurrent jobs: pooled RTT p50/p95/p99 A→B 190/1576/3043→199/1090/1710 ms. Final A/B repeat after the other heavy suite ended: 150/1882/2275→99/770/817 ms. Host load still declined 10.26→9.16, so this was not an isolated benchmark. Total wall and CPU for changes fell in all pairs. Startup and peak RSS were inconsistent. **Do not infer a browser speedup or change production defaults based on this result.**

## Browser check: keep the candidate experimental

[Matched flight data](browser-summary.json) for a separate four-run Chromium check. Same five Mid windows as above, Single page, horizon disabled, HD, Aerial → Fly, Shift+D, 900 × 620 viewport. Each arm used a clean Playwright browser process on the same SwiftShader renderer. The stock material setup ran throughout. A uses the original source, B changes **only** the canonical writer. Unlike the earlier PBR experiment, the two arms have different compiled JS; repeated builds of each arm matched byte-for-byte.

From a full checkout with `npm ci`, Playwright Chromium, Node 22, Python 3, GNU patch and Linux procfs, use a new output directory. The diagnostic observer must be present in Git history: fetch `experiment/stream-current-urban` if necessary. No Git branch is changed by the [runner](browser.sh).

```sh
out=$(mktemp -d)
bash tools/fence-survey/browser.sh "$out" A1 B1 B2 A2
node tools/fence-survey/compare-browser.mjs "$out" A1 B1 B2 A2
```

The runner pins world source `57a06b14cd5a78187db58f99d17c2fdfbbbc011a`, writer B `7adea597e2b9fb241f53c33a21a4cbba26cfd870` and observer `f31d13fc4779b282b864c80ce9c86bc0015896b5`. The [probe patch](observe-workers.patch) forces ordinary PBR setup and measures job round trips without changing requests. [Comparison](compare-browser.mjs) rejects differences in browser, renderer, starting and first-submitted poses, page bytes, classes, instance/part signatures, owner inventory, process counts or fixed-view PNG. Browser inventory is a structural check, not a digest of every vertex; the Node route checks typed-array bytes separately.

| Run in order | Click to ready, ms | To last GPU signal, ms | Four holds, ms | Hold p50 / max, ms | Camera tick p95, ms | Browser peak PSS, MiB | Host load range |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A1 | 10182 | 46765 | 17681 | 3247 / 5842 | 550 | 773 | 9.19–10.66 |
| B1 | 12148 | 43746 | 12166 | 2915 / 3349 | 756 | 728 | 9.01–11.28 |
| B2 | 10802 | 57110 | 16920 | 4517 / 4915 | 610 | 691 | 9.12–12.56 |
| A2 | 18384 | 57337 | 19653 | 3583 / 9538 | 449 | 816 | 11.03–15.35 |

The last signal is a nonblocking GPU work-ready poll after input, **not** compositor display. A hold starts at the first constrained update and stops at release or lease commit; p95 is the maximum for four observations. PSS samples cover the Chromium tree from first ready through that final poll, not VRAM. Host load is the observed initial and highest one-minute load, not CPU utilization.

All 16 handoffs and fixed-camera PNGs matched. B reduced total holds and peak PSS in both pairs, but camera tick p95 grew, B1 startup regressed, and a busy host affected A2. The second pair had almost identical full flight duration. The more robust finding is that dispatch preceded the first constrained update by only **0–3.5 ms** in all 16 handoffs. A Single page without horizon has no current prefetch lead. Test earlier dispatch separately from this writer; do not extrapolate to neighbourhood or horizon modes.

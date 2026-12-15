# Where a Single flight waits

**One instrumented control, not a speed comparison.** This tool stages an isolated copy of Scenurgy at `a3ac8af56739595dfd8b10547f0e4aec7260f53e`. No shipping source changes. The earlier observer commit supplies test scripts only; no previous PBR, canonical writer, prefetch, loading or admission change is applied.

## Replay

Use Linux with procfs, GNU patch/coreutils, Python 3, Node 22, and the repository's Playwright Chromium. Fetch `experiment/stream-current-urban` if the observer commit `f31d13fc4779b282b864c80ce9c86bc0015896b5` is missing. The two commits must be locally available. Run from the repository root:

```sh
npm ci
npx playwright install chromium
out=$(mktemp -d)
bash tools/stream-install/browser.sh "$out/control"
python3 tools/stream-install/analyse.py "$out/control" --compact
```

Use a new directory per trial. For a build-only check append `--bundle-only`. The [runner](browser.sh) archives the pinned app and worker, applies [clock probes](observe.patch) in a temporary tree, links the staged workspaces, and builds both entries together. A local server uses port 5464. Shift+D is real keyboard input following Aerial → Fly in the generation editor. The probe requests nothing on its own. A fixed Aerial PNG is captured **after** the timer ends. It is not a picture of a crossing in progress.

The [analyser](analyse.py) joins sent/received/posted/completed events by job ID and epoch across two dedicated worker realms, correcting their monotonic clocks by time origin. The first realm timestamp is the beginning of a message event, not the arrival of bytes. The outbound interval starts just before posting a completed packet and includes the call itself, transport and any scheduling before the host observer runs; do not add the call duration again. Worker service includes validation, cloning and channel preparation before posting. The nested application-reported compute span excludes some of these. Jobs can overlap: sums of worker spans aren't critical-path wall time. Quantized realm timestamps may disagree by a fraction of a millisecond, and the host observer can be reached just after a terminal promise continues. Negative transport gaps under one millisecond are clamped; larger violations, missing jobs and incomplete flights reject the record.

The local output includes raw clocks, job/guard samples, flight events, simultaneous process-tree PSS, bundle hashes, final PNG and the compact [diagnostic](diagnostic.json). Ignore legacy zero-valued material counters in the raw harness summary: there are no material setup hooks in this trial. The analyser omits them. Timings are elapsed milliseconds, not CPU, and the GPU signal means a nonblocking fence poll succeeded, **not** compositor scanout. No trace or image is sent anywhere.

## Observed control

Hillside homes 909, exterior Single / Mid geometry / HD, 15:00, horizon disabled. Chromium 134 SwiftShader, browser 900 × 620, initial canvas 900 × 409. Five signed pages, 751 occurrences including repeated owners, 33 successful replies including boot, no packet-cache hits during crossings. The [record](diagnostic.json) includes dimensions, poses, class counts, inventory signatures, packet lengths, overlap ledger and fixed PNG SHA-256. Inventory signatures cover IDs, classes, providers, placements and mesh part sizes, **not** every vertex byte.

| Target | Centre RTT | Owner tail | Until first pump¹ | Stage | Drain | Warm | Publish | Hold |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| −1,0 | 1293.2 | 272.4 | 3.4 | 676.0 | 6.3 | 169.9 | 18.2 | 2435.6 |
| 0,0 | 1917.5 | 316.9 | 13.4 | 265.7 | 13.9 | 333.4 | 22.5 | 2869.8 |
| 0,−1 | 399.2 | 265.7 | 1.1 | 239.8 | 8.2 | 121.3 | 14.1 | 1048.1 |
| 1,−1 | 1328.1 | 339.0 | 3.2 | 227.5 | 8.4 | 160.6 | 10.1 | 2073.7 |

¹ Included in Stage, not an additional cost. Hold counts from the first clipped control sample through release or publication. Guard-to-commit uses the clipping event instead of the following tick. Small timing differences and rounding are expected. P50/p95 holds 2073.7/2869.8 ms (four observations, p95 is the maximum). Control tick p95 332.5 ms. Generate → ready 7542 ms, flight → fourth GPU signal 24720.9 ms. Peak sampled Linux Chromium-tree PSS 869.3 MiB, including renderer 581.4 and GPU process 203.3, at 93 samples from ready through the last fence. This excludes Node and startup and is not VRAM. JS heap 112.3 MiB, not additive. The cloud host was shared: load 7.95–9.21, including concurrent unrelated Rust checks during the flight. No concurrent city renderer or heavy city test. Do not infer physical GPU performance or compare this single run with another city revision.

**Diagnosis.** Across 8427.2 ms held, the centre round trips totalled 4938.0 ms, including 4870.4 ms inside the central workers and only 63.3 ms from posting to the host observer. The external-owner tail took 1194.0 ms more. Installation through shader readiness took 2231.0 ms. About 1291 ms of that occurred in normal or spare pump calls and 918 ms between viewer callbacks (not proven idle time). No old-scene draw overlapped that installation period. The first stage included one unusually long slice of ~238 ms. No evidence here that waiting to call the **first** pump is the primary cause. This does not rule out rendering contention during an active, moving prefetch.

**Next check.** The stock gateway waits for all visible packets before dispatching their cropped external owners. Some candidate dependencies are known at layout time, but actual foliage and beach overhangs require completed meshes. Measure the timestamp and exactness of confirmed earlier owner addresses before considering any scheduling change. Keep final admission, cancellation, byte guards, sorted ownership and the two-worker limit.

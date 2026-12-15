# One warm external owner during centre realization

Isolated experiment. The repository's live gateway and generator are untouched; the candidate exists only as a [patch](candidate.patch). No extra worker, geometry changes, horizon extension, material shortcuts, cache-size changes, canonical writer changes or early camera requests. The base is `a3ac8af56739595dfd8b10547f0e4aec7260f53e` (same city as the passive [owner audit](../owners/)). Revisions after that pin are deliberately excluded.

## Why one

A centre's street assembly has already established a subset of the external pages whose objects cross its boundary. It is not safe to assume all eight neighbours, guess owners by travelling direction, or reuse the first GPU mesh without its crop. On the sampled route, the first signed address sorted by (x,z) from that subset was also the first final dependency each time. The candidate emits only this one address before the infill pass, not a partial packet.

* Only active visible exterior flight, one visible page, no horizon, no focus ring, both existing slots already warm, a successful previous window at the same map revision and a reusable light sample. No early work on boot, on a cache hit, in the background, after a stop before the hint, or without the flight input callback.
* The centre's own transport checks version, job ID, revision, epoch, centre, LOD and signed neighbouring address. Escrowed work has the gateway's normal stamp, exact signed bounds, cancellation signal, decode and byte reservation. It is not displayed or admitted to the cache until the centre's final list confirms its exact identity. A cancelled request drops both borrowers. Stopping after dispatch does not cancel an otherwise necessary stock window.
* If later lots introduce a lower address, the first borrower drains before both ordinary ordered lanes run; it does not get built twice. An unconfirmed address is discarded and the realm retired. Normal publication, per-packet validation and final sort are unchanged. No partial visibility or third credit.
* `tests/unit/vector-gateway.test.ts` in the patch exercises successful and invalid hints, duplicate suppression, delayed replies after retirement, reordered owners, cancellation, stale revisions, stopped input and ineligible modes. The warm signal is transport completion, not GPU or shader readiness.

## Reproduce

Linux with procfs, GNU patch/coreutils, Python 3, Node 22.16 and dependencies from `npm ci`. Fetch the exact city pin and `f31d13fc4779b282b864c80ce9c86bc0015896b5` (observer tools only) if missing. Start from the repository root, never point the runners at an existing results folder.

```sh
out=$(mktemp -d)
tool=tools/stream-install/overlap
bash "$tool/replay.sh" "$out/workers"
bash "$tool/near.sh" "$out/near"
# Each browser invocation stages its own copy. Keep CPU and port 5464 free.
npx playwright install chromium
for arm in A1 B1 B2 A2; do
  bash "$tool/browser.sh" "$out/$arm" "${arm%?}"
done
python3 "$tool/compare-browser.py" "$out"
```

To test the candidate directly, make a disposable detached worktree of the base, install dependencies, apply the absolute path to `candidate.patch` with `patch -F0 --batch -p1`, and verify `sha256sum -c /absolute/path/to/candidate.sha256`. Then run `npx vitest run --maxWorkers=1 --minWorkers=1 tests/unit/vector-gateway.test.ts`. The patch is zero-context, not for other revisions.

## Node: readiness, not playback

Two worker_threads running the bundled generation worker and the real gateway. Hillside homes 909, 15:00, Single, Mid, horizon off. Warm flight input is simulated as held only for this worker isolation; actual keyboard input is a separate browser measurement. The cold centre is (−2,0), then (−1,0), (0,0), (0,−1), (1,−1). A1 → B1 → B2 → A2 in a quiet window on the shared host, 05:18:26–05:19:10 UTC. A is stock and B is the candidate. Each starts a fresh process. No full digest during timing: separate B-proof and A-proof afterward.

| Run | Cold ms | Active sum | p50 | p95=max | Centre RTT sum | Owner tails | Active CPU ms | Peak PSS / RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A1 | 3313 | 5274 | 1236 | 1902 | 3816 | 1452 | 9592 | 408 / 412 |
| B1 | 3436 | 4869 | 1166 | 1695 | 3210 | 1654 | 11304 | 378 / 381 |
| B2 | 2822 | 4606 | 1296 | 1324 | 3100 | 1500 | 10162 | 404 / 408 |
| A2 | 2585 | 5257 | 1502 | 1621 | 3482 | 1771 | 10246 | 387 / 391 |

[Paired timings and hashes](summary.json). Warm elapsed was 7.7% and 12.4% lower; this is **not a demonstrated reduction in owner costs**. Centre RTT fell in both pairs, while the tail of all final owners after centre reply rose in the first and fell in the second. Cold startup (which did not issue any early owner) rose 3.7% and 9.2%. CPU rose 17.8% in one pair and fell 0.8% in the other. On the last B1 handoff the owner tail was 852 ms vs 435 ms for A1. The lead of 215–1058 ms before the central reply is neither saved CPU time nor avoided clipping. Do not infer physical GPU performance.

Each p50 and p95 uses nearest rank across just four warm handoffs. Wall time includes the gateway. Centre RTT includes queue and transport, not just worker CPU. Active CPU is process CPU summed over each generate call (worker threads and VM tasks included); concurrent workers may use more CPU ms than wall ms. Node process PSS is sampled every 150 ms and at phase boundaries; RSS is the OS high-water mark. Warm idle samples after 400 ms are not post-GC guarantees.

All six runs used two workers, 33 completed jobs including cold start, 751 occurrences across five windows, no packet cache hits, no additional or duplicate jobs. One provisional packet each on B's four warm windows (maximum 834,608 bytes). Five equal SHA-256 fingerprints over ordered frame records, array types, offsets, raw view bytes, sky and byte charges. In a [separate gate](near-proof.json), both variants admitted all 18 Near packets at three densities (0.20, 0.48, 0.84) with identical geometry hashes, IDs and charges: 2,340 occurrences including 122 fences, 134,778,540 bytes cumulative, largest 12,797,070 bytes. All 18 early callbacks named final dependencies. The Near gate tests admission, not speculation timing.

## Chromium: full flight rejects this proposal

Four fresh Chromium 134.0.6998.35 processes on Linux SwiftShader, 900 × 620 viewport, the same 909 / 15:00 / Single / Mid / HD route without horizon. Real Shift+D through four guarded handoffs. [Trial evidence](browser-summary.json) contains the camera poses, signed pages, inventory, commands, per-epoch costs, process sampling and bundles. A1 and B1 ran consecutively at 05:24:30–05:26:27 UTC; after a break B2 and A2 ran at 05:28:13–05:30:37. No concurrent benchmark renderer was scheduled during either pair. This is still a shared VM and four transitions per trial, not a device FPS claim.

| Run | Cold ms | Flight ms | Hold sum | p50 | p95=max | Tick p95 / max | Peak PSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|
| A1 | 8526 | 33599.4 | 12131.0 | 2734.1 | 4189.9 | 422.5 / 1142.1 | 768.3 |
| B1 | 10527 | 36727.7 | 13739.2 | 3273.5 | 5113.0 | 388.1 / 1019.6 | 821.4 |
| B2 | 10838 | 42402.3 | 12453.0 | 3091.9 | 4283.3 | 467.7 / 2338.5 | 833.9 |
| A2 | 8649 | 32264.4 | 12122.9 | 3029.5 | 4348.8 | 369.0 / 1218.2 | 792.2 |

| Warm sums, ms | Centre wall | External owner tail after centre | Stage |
|---|---:|---:|---:|
| A1 | 7657.1 | 1864.3 | 2548.8 |
| B1 | 7758.7 | 2700.1 | 3205.7 |
| B2 | 8179.3 | 1726.0 | 2475.9 |
| A2 | 6447.5 | 2682.8 | 2918.2 |

Hold means observed clipping at the residency guard, not a lock of the browser thread. Stage is the observed installation interval. These are wall spans, not additive CPU timers. Peak PSS is sampled Linux proportional memory across the Chromium process set during the measurement window through the last observed GPU fence, not VRAM or proof of physical scanout. All trials had 33 replies including boot, the same signed owners and byte charges, no packet cache hits, and identical final fixed-view PNG SHA-256 `001e22be4ad1c06823cfc16eb84857c06797b6ce29c362c7438cd1424e92d4d0`. That fixed 900 × 434 aerial readback does not imply frame-by-frame equivalence during flight. The application and worker JS hashes were stable within each arm, including a rebuild of B after type-only cleanups.

### Chronology and caveat

The original passive listener order check was too strong. A gateway's onmessage callback can dispatch work synchronously before a later passive listener observes that **same** event. B1 showed a 0.1 ms inversion. We changed only the offline diagnostic, not the browser instrumentation or playback. The secondary ±1 ms criterion remains explicit: B2 failed it once (3.6 ms), so retain B2 as a diagnostic rather than use it to argue for rollout. In B2 even a conventional boot crop preceded the passive listener by 5.3 ms but followed the worker's actual terminal post marker by 48.5 ms. Do not widen a threshold until a run looks good.

The causal check joins exact job IDs to worker terminal post starts, translated to the client's performance time origin, and verifies epoch, signed address, slot and expected final inventory. All eight hinted jobs across B1 and B2 started 316.4–2464.2 ms before the corresponding terminal post marker. Every ordinary crop in all four trials was issued at least 13.6 ms **after** its centre's terminal post marker. Thus there was real overlap; it was not a reliable win. Guard time rose 13.3% and 2.7% in the two pairs. Startup and PSS were also higher in both B trials, although no startup hints were issued, so those observations alone cannot identify causation. In the reverse pair a shorter owner tail coincided with substantially more centre wall time.

**Decision: archive only.** Do not move this patch into production. The next measurement should split centre CPU by provider family and preparation, construction, validation and projection, separately from transfer, renderer installation and worker scheduling.

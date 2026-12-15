# Rejected acquisition: stock two-boundary flight

**Not a comparable timing sample. No runtime change and no retry.** This records the single stock trace attempt after the published [procedure](../README.md). It uses the same app/worker digests, route, two observed fence poses, three page inventories and 20 worker replies. The shortened route completed; the result did not satisfy the diagnostic admission requirements.

| Independent blocker | Observed result |
|---|---|
| Host pressure under work | Preflight passed (0.27%, 0.88%, 0.13% host steal; at least 4438 MiB available). The measured run reached **11.15% steal**, above the 5% postflight limit. The final check did not run after the role assertion; its result is recomputed from the raw pre/post CPU counters. |
| Chromium timeline | CDP reported `buffer-lost`. No partial trace is used. No thread categories, task slices or trace clock alignment can be inferred from this missing data. |
| Process tree | Compared with the stock control, the tracing session added exactly one `tracing.mojom.tracingservice` process. All other roles matched. The existing role gate correctly rejected the comparison. The extra service belongs to the observer mode, not to the world. Its separate overhead was not measured. |

## What the passive LongTask samples do show

37 entries, no application overflow and zero browser-reported dropped entries. The [recomputed intersections](observation.json) are diagnostic observations only.

* On the 13 matched request-free approach intervals entering (0,0), the longest camera tick was **763.8 ms**. No new chunk worker, staging, warmup or first-ready fence overlapped this interval. **749.3 ms** was outside the known frame/spare hooks. Two LongTask entries overlapped **763.0 ms** in union. A LongTask can enclose rendering callbacks, synchronous native waits or other main-thread work. These are two concurrent descriptions of the same elapsed time, not additive costs.
* The P95 tick wholly inside the pending window for (0,0) was **32.6 ms** (n=170), during upload staging. Within it, observed frame pump took 19.4 ms, spare pump 6.5 ms and the outside residual 6.7 ms; no LongTask overlapped this particular interval. Individual work shorter than the LongTask threshold is not ruled out.
* LongTask covered 1634.7 ms of the passive 5107.1 ms Generate-click → ready window. The Playwright ready observation was later. Boot is not richly instrumented. Process CPU snapshots are cumulative over multiple threads and a broad window; they cannot allocate the camera gap to JS, Chromium, a worker or graphics.

The existence of long browser tasks during flight without a pending chunk is useful, but does not settle why the callbacks were held up. Do not report throughput, a graphics bottleneck or an input regression from this attempt.

## Recheck saved data only

```sh
d=tools/stream-install/byte-bound/chromium/short
python3 "$d/rejected/inspect.py" <saved-run-directory>
```

This is a separate offline reader of the rejected acquisition. It confirms the exact additional role, lost buffer and over-budget steal; it does not change or bypass the original runner or allowlist. Raw trace, process IDs and bulky captures are not in the archive.

## Next evidence

No repeated capture on this host without a new suitable slot. If a later run is authorized, the short `longtask` mode can independently observe document-side timing without the extra tracing service. CDP requires a separate, bounded, main-thread-oriented proposal with independently checked category coverage, trace completeness and observer overhead. Keep these requirements separate from host pressure and bundle/scene identity. Do not simply grow the trace buffer or accept extra roles in a comparison.

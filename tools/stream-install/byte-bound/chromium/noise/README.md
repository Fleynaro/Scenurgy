# One stock / stock noise control

**Pressure mismatch: this control is diagnostic only.** These are two fresh Chromium processes with *the same A app and worker*, not a third treatment pair or a statistical test. They are intentionally excluded from the [A/B then B/A results](../README.md). No candidate patch is applied, served or selected. The common observer still runs.

## What was fixed first

The [contract](contract.json) was hashed before these runs: `02f65a782a18203e16238bf2ce9c9a2eac93cf6f504cd3342e67072907219199`. Pinned urban runtime `52c3e2f89e6d8570aa42b0c9630760afb3dd0e04`. Browser, software renderer, process roles, app and worker SHA-256, scene, four fence views and final PNG must all match the original control. This run used a separate directory containing only the original A bundle and observer files. The runner rejects any B bundle in the stock-only results directory, any changed hash or an existing combined record.

Compare absolute A3–A4 differences against the disputed A1–B1 differences **per metric**, not a pooled effect:

* For the (−1,0) → (0,0) approach, require the same 15 ticks and use only ordinals 2–14, wholly clear of dispatch, upload, warmup and first-draw tails. Compare their maximum and their sum. A shared ordinal is not proof of the same intermediate camera coordinates.
* On the same leg, compare the nearest-rank P95 of intervals wholly inside dispatch → commit. Also compare Generate → initial ready separately.
* A difference met or exceeded by this control is within the observed stock-only variation in that environment. A smaller control spread does not establish a regression or improvement. Use the first pair as a pressure reference only if the controls differ by at most 3 percentage points in host steal **and** both are in [20.84%, 28.86%] (the first pair extended by 3 points at each end). A close pair below this band is a lower-pressure calibration; otherwise label unmatched. This is a descriptive indicator, not a per-process measurement.

## Reproduce

Use the same toolchain as the [parent replay](../README.md), including Node 22.16.0 with the fixed Chromium build on Linux. Allow at least 3600 MiB available memory, avoid simultaneous builds or renders, and use a fresh directory. The stock-only build and run modes are separate from AB/BA.

```sh
d=tools/stream-install/byte-bound/chromium
out=$(mktemp -d)/control
bash "$d/replay.sh" "$out" build-stock
bash "$d/replay.sh" "$out" AA
python3 "$d/segments.py" "$out" > "$out/segments.json"
python3 "$d/gaps/analyse.py" "$out" --compact > "$out/gaps.json"
python3 "$d/noise/compare.py" "$out" > "$out/report.json"
```

[Offline comparison](compare.py) recomputes the frozen reference deltas from the original records. A failed identity check or incomplete leg is not an alternative sample. No retries or cherry-picked trials.

## Observations

[Both runs](report.json) crossed all four boundaries with the same endpoint and matched the pinned 33 replies, scene and rendering checks. Host steal was **29.72% and 40.34%**, a 10.62-point spread. Both exceed the upper reference bound of 28.86%, and the spread exceeds 3 points. A3 and A4 are not a comparable-pressure calibration of A1/B1.

| Metric (ms) | A3 | A4 | Absolute control spread | Absolute A1/B1 difference |
|---|---:|---:|---:|---:|
| Max, 13 steady ticks into (0,0) | 3992.0 | 3437.0 | 555.0 | 219.7 |
| Sum, same 13 ticks | 21749.7 | 22430.7 | 681.0 | 1.7 |
| P95 entirely inside pending load, same target | 26.5 (n=184) | 30.8 (n=325) | 4.3 | 12.8 |
| Generate to ready | 11934 | 15760 | 3826 | 1171 |

| Run | All tick gaps n / P95 / max | Frame gaps n / P95 / max | Four holds sum | Peak PSS MiB |
|---|---:|---:|---:|---:|
| A3 | 651 / 347.2 / 3992.0 | 650 / 346.6 / 3989.4 | 13536.7 | 799.1 |
| A4 | 905 / 418.7 / 3686.4 | 904 / 421.1 / 3689.2 | 27255.4 | 765.3 |

The largest gap of **each entire flight** occurred outside new requests or staging, with 3975.5 / 3992.0 ms in A3 and 3646.8 / 3686.4 ms in A4 outside the observed main callbacks. The latter peak was on the approach to (−1,0), not the matched (0,0) leg. The bootstrap crop assignment was identical; later worker assignment varied even with the same executable.

The spread exceeded three reference differences, but not the pending-load P95. This shows substantial variability on this VM under changed pressure; it does **not** resolve causality for any of those effects, invalidate the original observations or certify a rollout. In particular, the change in total hold between the two A runs is not an estimate of error to subtract from A/B.

## Stop here

These wall-clock intervals cannot distinguish long JS tasks from browser scheduling or GPU/compositor backpressure. A separate short trace would need a passive observer of long tasks with their own start/duration, per-callback and per-draw boundaries, and process/thread CPU samples aligned to the same time origin. Keep the same route through (0,0), scene and digest checks; compare the same ordinals and separate the startup remainder from the initial worker request. Do not infer thread utilization from proportional memory or change the runtime based on this control.

See the [future preflight and short-trace plan](NEXT.md). This filter is separate from the frozen A/A contract.

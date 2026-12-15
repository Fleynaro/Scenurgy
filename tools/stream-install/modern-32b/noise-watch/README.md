# Host pressure witness for the current streaming experiment

**Apply-only diagnostic; no new browser timing result.** The same A bundle on the modern pin completed the stock route twice, but on both occasions host pressure rose after preflight. The second [rejected record](quiet-rejected.json) captures the new host-only gate, the runner's own preflight and the active-flight counter. No B trial or AB/BA pair started. These records cannot be compared as performance data.

| Scope | Host steal |
|---|---:|
| Host-only before second attempt, three five-second samples | 0.47% / 0.24% / 0.07% |
| Runner preflight, before Chromium | 0.07% / 0.04% / 0.13% |
| During the complete second stock flight | **20.55%**, rejected above 5% |
| Previous stock attempt under work | **22.03%**, rejected |

The second run kept the exact frozen A, route dimensions, four crossings, 33 replies and endpoint PNG. `/proc/stat` was readable; CPU pressure (`/proc/pressure/cpu`) and cgroup controllers/CPU accounting were **unavailable, not zero**. These facts do not establish whether the intermittent load is local, host-side elsewhere, graphics-related or causally responsible for any frame gap.

## Test the sampler without Chrome

```sh
d=tools/stream-install/modern-32b/noise-watch
python3 "$d/host-sampler.py" self-test
```

The tests use synthetic counters. No real workload or live sampling is required. Delayed ticks, implausible wall/monotonic alignment, reset counters and incomplete files produce unavailable buckets or fail closed.

## A future separately approved, exclusive slot

Keep the same current pin, ordinary `probe.mjs A` variant selection, pinned Chromium, browser digests, route, and verification. The additional witness only samples aggregate `/proc/stat` about once per second from a separate process. No browser scripts, stack metadata, process inspection, CUA or GPU probes. It requires a fresh scratch log/stop path, bounded to nine minutes. Use an existing dedicated slot, not concurrent with other workloads. The control preflight and every postflight gate still apply.

```sh
d=tools/stream-install/modern-32b
out=/absolute/path/to/prepared-proof-directory
log=$(mktemp -d)
python3 "$d/noise-watch/host-sampler.py" capture "$log/cpu.ndjson" "$log/stop" --seconds 540 &
sampler=$!
# Only AFTER a fresh, admitted smoke and the Node proof on these same bundles:
status=0
bash "$d/replay.sh" "$out" AB --slot-confirmed || status=$?
touch "$log/stop"
wait "$sampler"
# Existing complete load files only; do not read winner timings to decide admission.
python3 "$d/noise-watch/host-sampler.py" review "$log/cpu.ndjson" "$out/A1/load" "$out/B1/load"
# If the ordinary runner or the independent check rejected either member, the pair stays rejected.
test "$status" = 0
```

Run one pair per fresh host log, with a clean stop signal; for reversed order name the two load files in that actual execution order. This sampler reports how much over-threshold time was observed strictly **inside** the uncertain one-second timestamp bounds, plus a count of possibly overlapping intervals. It does not decide admission from arbitrary single-second spikes or re-run promising-looking trials. Incomplete caps or censored intervals are marked; missing counts never become zero load. The whole-pair pressure verdict follows the same aggregate 5% maximum and 3-point spread, independently of this finer timeline. The ordinary runner also checks identity, scene and stage completion. No inference that a pass guarantees stable clocks or that a fail locates a blocking function.

Next meaningful comparison requires a host whose low preflight pressure remains low **during** work; do not repeat the same pair on this host simply for a favourable sample.

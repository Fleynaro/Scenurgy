# Next diagnostic: pressure gate and one short trace

**Plan only. No browser or build is launched by the gate.** These stricter pressure limits are for future measurements, not a new acceptance rule for the existing [stock pair](README.md).

## Admission (Linux, Python standard library)

From the checkout root:

```sh
d=tools/stream-install/byte-bound/chromium/noise
python3 "$d/preflight.py" --self-test
# Negative control: the archived A/A pair must return 2, steal and spread.
python3 "$d/preflight.py" --after "$d/report.json"
# Only in a separately reserved quiet slot, before a future capture:
python3 "$d/preflight.py" --before
```

[Gate](preflight.py) returns 0 on acceptance, 2 on refusal or missing data. It reads only aggregate CPU counters and available memory unless given an explicit result file. It samples three consecutive five-second windows. Each must have >3600 MiB available, ≤20% non-idle work excluding I/O wait and steal, ≤5% I/O wait, ≤5% steal and ≤3 percentage points of steal spread across the windows. Invalid or reset counters and delayed sampling fail closed. These are conservative screening choices, not a guarantee of stable clocks.

A successful preflight does not override pressure **under load**. Run `python3 "$d/preflight.py" --after "$record"` on a completed record containing one, two or four entries in `trials`, each with a measured `hostStealPct`. Require maximum ≤5% and range ≤3 percentage points as well as the independent scene, input and process checks. A refusal stops the slot; keep any raw output as diagnostic, do not keep retrying until a favourable sample appears.

## One bounded follow-up, not another full benchmark

1. Use one unchanged A build on the same urban tree, Chromium version, viewport and software renderer. Keep seed 909, start (−2,0), Aerial → Fly, Shift+D and the same first two boundaries. End after the first GPU-ready observation for (0,0). A short trace is **not** an additional complete four-boundary trial. Reject a changed endpoint inventory, pose or worker reply sequence. Retain control ordinals 2–14 only if all 15 approach updates and the 13 request-free intervals can actually be matched.
2. Collect passive main-document long-task start/duration only, with a bounded buffer and an explicit unsupported/dropped-data flag. Keep frame, camera, draw, queue, worker-send/reply and publish clocks. Stamp Generate, first completed request, shader readiness and initial ready separately. Export observations after capture. Do not assume that an unobserved long task means the main thread was idle.
3. Where supported, sample cumulative CPU time of the controlled renderer and GPU processes and renderer main thread independently in the existing external sampler. Align samples to the browser monotonic timeline with uncertainty bounds. Keep only relative times, roles and deltas, not command lines, process identifiers or project data. Process CPU includes workers and is not main-thread time. If clocks or thread attribution are unavailable, mark them missing rather than inferring from frame gaps.
4. Intersect the longest approach interval and the pending-load P95 witness with long tasks and client callbacks; report overlaps and residual wall time, not additive thread cost. If the residual is still ambiguous, stop. Only consider a later matched A/B when a specific measurable mechanism and a stable host exist. A local hardware run requires a separate request and a fresh baseline; never pool it with the software renderer.

Treat the host check as a necessary filter, not an identity check. The frozen bundle digests, observer version, renderer, scenario and process-role contract remain separate requirements even on an otherwise quiet Linux host.

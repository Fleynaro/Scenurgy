# Reproduce the Kondratovo Models A/B

Use the **same** Scenurgy checkout and running local Models dev server for both modes.
The harness launches a fresh, isolated Chrome process per command: it neither uses
an opened browser's profile nor connects to MapToGame. These commands assume the
app is already serving Models on port 4198, and Playwright/Chrome are installed.

    node tests/browser/real-city-game-cells-benchmark.cjs run-on sample on flight
    node tests/browser/real-city-game-cells-benchmark.cjs run-off sample off flight

Set MODELS_BENCH_PORT if Models is on another localhost port. Reports go into
%TEMP%/scenurgy-kondratovo-models-bench (or MODELS_BENCH_OUT), not Git.
Replace sample with images if native canvas verification screenshots are needed.
Run sequentially on an idle machine, never with two benchmark browsers on the same GPU.
Do not edit the model/core or change graphics, server build, or configuration between runs.

The harness uses the real ModelViewer canvas (1600×813 window, scale 1, Day / HD once
loaded and the default overview preset). It records the first draw with populated model
geometry, applies the same wheel sequence, takes eight identical bounded camera stops
to stress transitions, then makes the existing Babylon camera travel a continuous
568 m path in 6.2 s at 11 m elevation. The worker/GPU queues are allowed to settle
independently after the actual camera has reached the final station.

The real WebGL draw counters and intervals are separated from the main thread RAF
interval and Long Task counters. The pause-bearing 8-stop test is **not** an FPS test.
GL triangles include passes, while the GPU resident count is the installed geometry
total and the stage may also include worker-built geometry not yet installed. The
nearest ownership sampling checks real game cell IDs in Babylon against a conservative
56 m interior of the effective near radius; a pending queue or an out-of-view cell does
not by itself mean a missing street.

## Recorded paired checkpoint

On Windows, Chrome + hardware Direct3D11, same application revision and route:

| Metric | Game cells ON | OFF (all-scene) |
|---|---:|---:|
| First populated overview draw | 3.36 s | 3.95 s |
| Resident triangles, overview | 7,761 | 246,160 |
| Continuous route paint p95 | 7.1 ms | 7.1 ms |
| Continuous route worst paint gap | 27.9 ms | 7.3 ms |
| Continuous route main JS time | 4.27 s | 0.95 s |
| Resident triangles, settled finish | 40,576 | 246,160 |

The 19 finishing gameplay cells settled with no pending worker or GPU upload jobs.
All 48 nearest-zone sampling points on this run had the expected cells, and both modes
had zero Long Tasks in the continuous route. One pair is not a general FPS or hardware
claim. The streaming mode reduces rendered geometry and overview load, but it does
not reduce CPU work on this route. A steady-state view may be the same at street level
even if the whole-city mode has far more geometry loaded beyond the frame.
 
### Resident selection, re-entry and interrupted build
`node tests/browser/real-city-game-cells-benchmark.cjs route-back sample on flight return-and-switch` flies the identical 568 metres back after proving that the starting house's live mesh was released, then picks exactly the same façade feature and material with a real pointer click. Two separate pending-build races deliberately hold one **completed browser worker reply** during a mode switch and release it into the new session. Counts and actual paints are in the private JSON, not in the source.
 
`node tests/browser/real-city-game-cells-benchmark.cjs natural sample on natural-switch` instead toggles both modes without any artificial holds, while issuing no-op wheel wakes to keep graphics drawing. It separates paint gaps, worker times and long main-thread tasks from wall time; an inactive, sleeping canvas is not an FPS measurement.
 
### Whole-scene handoff, local ordinary runs (73 reconstructed source groups)
All four runs kept the same 323,051-triangle full scene, real camera, RTX 3080/ANGLE, HD, and selection. These measurements used **no held worker messages**. The earlier one-shot whole-scene install produced a worst 840.3 ms real paint gap (worker latency is measured separately). With hidden, frame-budgeted static buffers plus deferred semantic names, three fresh Chrome processes measured OFF worst gaps of **97.4, 76.3 and 90.7 ms** (median 90.7; range 76.3–97.4). Whole-scene readiness was 2.01, 1.94 and 1.46 seconds. The corresponding back-to-stream peaks were 34.9, 28.0 and 62.6 ms. This reduces an interaction freeze; it does not guarantee more FPS or faster completion. Cell and upload queues drained, no extra IDs remained; the separate out-and-back click test retained exactly the same public façade selection.

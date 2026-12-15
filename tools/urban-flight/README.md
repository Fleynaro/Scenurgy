# Direct-rendering city flight comparison

[Tools](../README.md) · [Editor](../../apps/client/generation/README.md)

This experiment isolates **one variable** on the modern city generator
(`3d3168a8b47e42458304ec2071444d7166fc91d4`): PBR property setup on
a never-bound material. A runs the ordinary setup. B runs the same
function through Babylon’s per-material `atomicMaterialsUpdate`. Both
use the same bundle, property order, existing worker admission, native
geometry, existing preview rules, movement guard and render
queue. There is no buffered display, alternate scheduler, new fence or
cache policy in this test.

[The observer](observe.mjs) is injected by [the probe](probe.mjs) before
boot. In normal use no observer is installed; the query parameter on
its own cannot select B. The [typed hooks](../../apps/client/generation/flight-bench.ts)
carry counters and timing events only. Shader and upload counters wrap
WebGL2 calls identically in both arms. No per-property or per-polygon
trace is emitted. Every new finish records constructor and setup wall
times, counts of calls over 20 ms, and the sum of scene entry counts at
creation. That count is a proxy for work traversing meshes, not a count
of actual submeshes looked up by the driver.

## Reproduce

Use Node 22, the lockfile's esbuild and Playwright Chromium, Python 3
and Linux procfs. From the repository root, [build](bundle.mjs) both
entry points once and [serve](serve.mjs) the unchanged bundle on loopback.
Use a fresh output directory and fresh browser per arm.

```sh
set -e
export ORIGIN=http://127.0.0.1:5464
dist=$(mktemp -d)
node tools/urban-flight/bundle.mjs "$dist"
node tools/urban-flight/serve.mjs "$dist" &
server=$!
trap 'kill "$server"' EXIT
until curl -sf "$ORIGIN/generation.html" >/dev/null; do kill -0 "$server"; sleep 0.1; done
for arm in A B; do
  export OUTPUT_DIR="run-$arm"
  mkdir "$OUTPUT_DIR" || exit 1
  sha256sum "$dist/app.js" "$dist/generation.worker.js" > "$OUTPUT_DIR/sha"
  python3 tools/urban-flight/linux-pss.py node tools/urban-flight/probe.mjs "$arm" || exit 1
done
node tools/urban-flight/report.mjs run-A run-B
node --test tools/urban-flight/report.test.mjs
npm exec -- vitest run tests/unit/vector-streaming.test.ts
```

The route is Hillside homes, seed 909, page (−2,0), Single page, no horizon, Mid geometry,
HD materials, Aerial, Fly, hold Shift+D through four actual replacements.
To check another route, use the same EXAMPLE, PAGE_X, PAGE_Z, EXTENT, GEOMETRY
and HORIZON environment variables in both runs. Never compare a partial
run or silently fall back to a smaller world after a rejected request.
For repeatability, keep browser version, rendering backend, visible
raster, viewport and host load comparable; reverse the pair order for
a follow-up. The old buffered trials used different geometry, delivery
and presentation and are **not** a comparison group.

An earlier exploratory Metropolis 321 case (Far, HD, 3×3, Compact, page
−3:0) reached the initial ready signal after 50,966 ms on a busy software
renderer, but did not complete the requested route within the 147 s
post-input limit. There is no treatment for that incomplete pilot. It
does not identify which step stalled; the probe now snapshots a partial
trace on timeout. Do not use that case as the baseline for Hillside.

## Interpreting the output

- [Report](report.mjs) verifies each final PNG against its recorded
  SHA-256 and compares both JS digests. Compare browser, renderer, scenario, initial pose and extent,
  tickets' working inventories and first render poses, page footprint
  and the fixed view after the flight. The inventory hashes IDs, class,
  provider, placement, yaw, part names and sizes (including the survey
  and apron); it is not a byte-level hash of every vertex. The final
  screenshot uses the same Aerial view after leaving Fly, outside timing.
- The clock to first GPU work ready ends when the original WebGL2 queue
  observes a signalled fence for the new lease's first submitted draw.
  No busy wait or forced flush. This is NOT compositor presentation time,
  and the gap to the poll can include CPU contention. The packet begins
  after the worker response has passed admission. Wall measures the
  gateway request, not a sum over concurrent workers. Stage includes
  waits; pump time includes driver waits and old-window disposal.
- Guard time starts at the first observed constrained update and stops
  at release or commit, whichever comes first. The first clipped tick's
  preceding interval includes travel and is **not** charged: in B one
  such interval was 4,204.9 ms. The field `firstClipTick` preserves that
  separate stall. Ignore successor clipping after the swap. Percentiles
  use nearest ranks; with four swaps p95 is the maximum, not a population
  tail estimate. [PSS](linux-pss.py) is sampled over the Chromium tree
  every ~250 ms between ready and the last requested fence notification.
  Role breakdown uses the *same snapshot* as the total peak, excludes
  Node and is not VRAM. JS heap is a separate main-page sample.
  `hostLoad1m` is the host's one-minute load average at first sample,
  maximum and last sample. It is not CPU utilization of the browser.

## 2026-12-15: matched inputs, no promotion

[Paired trace extract](hillside-909.json), A then B. These are the new
city's actual five consecutive native windows, not buffered replays.
Chromium 134.0.6998.35, SwiftShader, two workers, 900 × 620 viewport,
900 × 409 flight canvas at entry. The final fixed-pose canvas was
900 × 434 in both arms. Seed, hour, camera direction, geometry, byte
counts, inventory signatures, all four first-draw positions, editor and
worker bundle hashes, and final PNG matched. No admission failures,
render errors or replacement of material quality. The route traversed
(−2,0), (−1,0), (0,0), (0,−1) and (1,−1), with 10/14/19/21/22
garden-home occurrences and 90/65/22/31/21 grass-class occurrences.
The largest frame was 12,283,804 bytes and 172,011 triangles.

| Milliseconds unless noted | A: stock | B: atomic |
| --- | ---: | ---: |
| Generate click → initial ready | 19,428 | 9,169 |
| Four-handoff flight → last GPU poll | 50,069.7 | 55,773.2 |
| Request wall p50 / p95 | 2,668.0 / 4,760.5 | 2,145.2 / 7,792.7 |
| Packet → GPU work ready p50 / p95 | 1,781.1 / 3,253.1 | 1,831.4 / 2,382.8 |
| Guard time p50 / p95 | 3,520.9 / 7,145.9 | 3,143.7 / 8,721.4 |
| Total guard time | 18,405.3 | 19,813.6 |
| Four staging periods, total | 5,346.7 | 4,029.3 |
| Constructor / setup, 333 new finishes | 519.5 / 359.2 | 406.5 / 88.2 |
| Camera update gap p50 / p95 / max | 16.8 / 386.6 / 2,499.6 | 16.8 / 431.4 / 4,204.9 |
| Tree PSS peak, MiB (samples) | 762.5 (172) | 805.9 (178) |
| Renderer / GPU process MiB at peak | 463.8 / 214.7 | 508.2 / 214.8 |
| Browser / both zygotes / network MiB | 40.5 / 18.0 / 25.3 | 39.7 / 18.1 / 25.0 |
| Main-page JS heap peak, MiB | 109.1 | 101.8 |

Both runs had six Chromium processes. The PSS difference is mainly in
the renderer, not the GPU process, and is not evidence of a leak. The
host load ranges differed (one-minute peak 11.78 vs 15.22). Initial
setup cost only 41.1 vs 17.6 ms, so the large startup difference
**cannot be attributed** to this change. Setup saved 271 ms of a
1,317.4 ms difference in total stage wall time. No additional
`bufferData`, `texImage2D`, shader compiles or program links were
observed from preparation to the first submitted draw in either arm.
This does not rule out GPU work or earlier uploads.

The slowest handoff for both arms was (−1,0) → (0,0). Most of the
hold preceded packet arrival. The [gateway](../../apps/client/generation/gateway.ts)
first requests the centre, then the required cropped owners. There are
zero cache hits and no horizon jobs here. The [worker](../../apps/client/generation/generation.worker.ts)
records time through generation and cropping, **before** validation,
clone, channel packing and transport. Summed worker times of 5,158.0 /
7,771.2 ms overlap across two workers; they are not CPU time and
subtracting them from request wall time cannot isolate messaging.
Time the centre and owners separately next, including planning, native
construction, validation and transfer. This small, busy-host trial
does not establish a speedup, smooth flight, or performance on a phone
or physical GPU. Keep stock setup as default.

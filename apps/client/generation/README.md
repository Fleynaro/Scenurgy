# Vector world generator

Choose **New world** on Home. The vector map is the input for world
generation. You can draw requirements or start from a seed, then explore
the generated scene. Use **Import** to resume an exported map.

## Start with a text prompt

Choose **Prompt to map**, describe the world, then **Draft map**. The
configured local model relay converts only those words (and the current
fallback seed) to the same v1 JSON that the vector tools already use.
It does not receive the current drawing, change the seed unless requested
in text, or start a geometry job. Inspect the proposed JSON and choose
**Use draft** to replace the editable map; Undo restores the previous one.
Use **Generate** only after reviewing the layout.

Specific instructions such as “make a 300 m hillside town with a river
running east to west, a bridge, a residential district north of the river,
and one commercial building by the bridge” are easier to place than
unsized landmarks. State a distinct indoor or outdoor scope, and let the
generator choose the details you leave open. If the request needs
clarification or is outside the current vocabulary, the editor keeps
the current map. The local translator is optional; JSON import and the
drawing tools work without it. Configure the existing model provider
server-side; do not put API keys in client code.

## Author a document

- Start with an editable example, clear it or choose **Exterior** /
  **Interior**. Changing modes creates an empty plan. Undo restores the
  previous drawing. No example name is sent to generation.
- With **Area** or **Line**, choose a role, then click the corners and finish
  with Enter or **Finish**. Drag instead for a freehand outline. The stroke
  is simplified in metres; the SVG grid never stores requirements. **Point**
  places an anchor. Escape cancels. A keyboard user can focus the board,
  move with the arrows (Shift for a larger step), add vertices with Space
  and undo an unfinished corner with Backspace.
- **Select** a shape or use the left feature list. Drag its handles or type
  coordinates. **Insert vertex** bisects an edge; at an open end it extends
  the final segment. Shift-drag pans, the wheel zooms at the pointer, and the
  three map buttons zoom or refit. X points right and +Z up. Heading 0°
  points along +Z; 90° points along +X. The file stores radians, in metres
  quantized to 1 mm. All floors use the same XZ reference.
- Leave each axis at **Auto** to inherit, or set an explicit number from 0
  to 1. Zero is not Auto. For area quotas, set an object class and count.
  Pins are exact. Object-specific context, provider and scalar controls
  are optional. The inspector never hard-wires a builder for a selected
  class. See [the public schema](../../../asset-packs/generation/contracts.ts)
  and [admission limits](../../../asset-packs/generation/core/geometry.ts).
- The dashed square marks the current page request, not a world boundary.
  Use **Page X/Z** for remote signed addresses and **Extent** for a single
  128 m page or its 3 × 3 neighborhood. The view centre chooses the middle
  page. Floor selection changes which indoor features are emphasized.
- **Validate** checks the document, not physical feasibility. **Export** and
  **Import** exchange an admitted v1 JSON vector document only. Invalid
  imports do not replace the draft. Keep a file before leaving the page;
  the map file does not include rendered geometry, camera pose or runtime checkpoints.

## Generate and inspect

**Generate** requests the dashed area from a dedicated pool of one or two
module Workers. The map is the input, not the example name or a raster.
**Cancel generation** closes the current leases. An error or cancellation
does not substitute a different draft or publish a partial frame. After an
edit, **Previous result** explicitly labels the old preview as stale. Only
the most recent successful window is reused, within this tab.

- **Horizon** defaults to **Wide** for exterior maps. The dashed 3 × 3
  neighbourhood stays native (384 m). Another 112 real, simplified
  landscape pages extend the populated width to 1,408 m; sparse ground
  and water continue to 4,992 m across. **Compact** covers 896 m of
  survey geometry with 3,456 m of terrain. **Detail only** restores the
  isolated native view. This selector
  is independent of geometry and material quality. At the signed world
  limits the distant ring truncates rather than wrapping. Indoor views
  never request it.
- Start with **Far** geometry for a neighbourhood. Request **Single page**
  before trying Mid/Near on a large district. An owner outside the window
  contributes a whole occurrence only if its geometry reaches into the
  window. Requests beyond the one-hop, packet or resident budgets report
  a problem instead of thinning the plan. Pan the map for a remote start or
  enter **Fly** to continue across signed page boundaries. Follow keeps the
  current window visible while it prepares the next one. With a horizon,
  a neighbourhood can start preparing one leading neighbour up to 48 m
  before its normal handoff. A reversal towards the centre cancels the
  speculative ticket. Handoff is still 8 m beyond a page edge; a single
  page transfers at the edge. There is no unloaded terrain under the moving observer:
  ground-level travel waits at the loaded limit on a slow or refused job.
  High above a complete neighbourhood, Fly has additional camera-only
  runway above the real survey. To descend there, wait for the native
  neighbourhood to arrive or return over the current one.
  Returning to a prior centre regenerates its deterministic content.
- **Hour** samples the outdoor sky and sun. In the preview, **Eco**,
  **Standard** and **HD** are separate from geometry: they change GPU
  sampling and material quality on the same Worker result. Use **Expand**
  for a larger canvas. The details below the canvas show page/owner counts,
  transferred buffers and metadata, worker time, scene setup and draws.
- **Frame presentation** defaults to **Direct**. Try **Buffered** if
  the interface freezes while WebGL draws. Changing this option exits
  Fly and remounts the preview, not the map. This experiment needs WebGL2
  syncs and a 2D canvas. It keeps one additional full-size surface and
  copies completed frames; that can add latency or cost more on a fast GPU.
  If the required canvas support is missing, the preview returns to Direct.
  There is no automatic resolution, material or LOD reduction.
- Drag to orbit, wheel to zoom and right-drag to pan. Contextual view
  buttons target actual generated occurrences. **Floor plan** is a
  non-destructive slice at the selected storey. **Fly** enables WASD,
  E/Q, drag-look and click inspection of source, class, provider and native
  part. Escape leaves flight, then expanded view, then the 3D preview.
  The camera is an observer; it neither simulates collision nor saves state.

### A generated district at three scales

These are the same **Metropolis** request, seed 321, at page (0, 0), 3 × 3
pages, Far geometry and HD materials. One Babylon preview in Chromium,
three observer positions. These older **Detail only** captures show the native preview boundary;
neighbouring lots have not been painted into the background. Frames from
[978c0c4](https://github.com/Fleynaro/Scenurgy/commit/978c0c4c4741a1b62f8d2d319ce9ebff97348833)
with the camera presets alongside this guide; evolving builders may change
the appearance. For a new capture select the example and **Generate**,
then choose the named view and capture the canvas at native resolution.

![Skyline: oblique view through the district](images/Skyline.jpg)
![Street: a junction seen at walking height](images/Street.jpg)
![Interchange: one route passes above another](images/Interchange.jpg)

### Try a new world from a seed alone

Select **Exterior**, clear the features, then set seed **93846**, **Single
page**, **Far**, and page X **4544**, Z **3504**. Generate. There is no
drawn city at that address, but the generator infers it from the local
macro-cell. Page X **−7400**, Z **6480** is another independently generated
district. The [cold generation gate](../../../tests/integration/vector/remote-discovery.test.ts)
checks real roads, buildings and terrain on both pages, compares their
geometry hashes after reversed demand, and never generates the origin.

### Scope of the latest checks

The [metropolis gate](../../../tests/integration/vector/metropolis.test.ts)
checks actual building footprints, not lot reservations, on a held-out
skew drawing. It checks for a taller core, a more residential fringe,
multiple building classes and oblique frontages. It checks that three
geometry tiers keep the same instances and owner pages. This is a sampling
gate, not a guarantee that every city or page has identical density.

Use the smaller view or lower geometry tier for dense pages. The hard
packet budget is 16 MiB per page, with a 96 MiB resident frame budget.
A measured dense Mid page uses about 9.2 MiB, above the 4 MiB target.
Chromium visual and continuity runs use software WebGL and do not
establish phone FPS, launch latency or memory use on a physical GPU.

### Landscape and interior traversal

The **Highland grotto** example (seed 817, Mid geometry, HD materials) is
shown looking into the cave and back out from below its entrance. The
rock is still visibly faceted; the cave mouth and passage are real
geometry, not a decal on the terrain.
[Terrain integration checks](../../../tests/integration/vector-terrain.test.ts)
sample the open passage, intact roof and seam on signed neighboring pages.

![Cave mouth in the mountain cut](images/Cave-Entrance.jpg)
![Looking back at the cave mouth from below](images/Cave-Below.jpg)

The following frame is a separate authored two-floor level after flying
up its native stairs. It tests camera traversal, not player collision.
The [interior checks](../../../tests/integration/vector-interiors.test.ts)
test clearances and supported furniture independently.

![Generated upper room after following the corridor and stairs](images/Interior-Upper-Room.jpg)

### Streaming measurement

On the production build with Chromium software WebGL2 and two dedicated
Workers, **Metropolis** at seed 321, Far geometry, a 3 × 3 window and
HD materials travelled from (−1, 0) to (0, 0) and back. The return
restored the 664 occurrences and charged 61.0 MiB, the same as the initial
window. Heading and altitude were unchanged at both handoffs. On each
handoff, four computed page packets were reused; 640 GPU template meshes
were retained. The cold generation took 12.32 s before scene mount.
Generation on the outbound/return handoffs took 8.03/7.00 s, and
scene updates took 2.34/0.48 s. These are single measured wall times,
not an FPS or launch SLA. This is an explorable moving window, not a
promise of an unlimited horizon or instantaneous paging.

These measurements predate the separate observer light cache. With a
fixed drawing, LOD and hour, moving one page horizontally or vertically
keeps six of the nine foreground packets. Changing only the hour requests a
lighting sample without rebuilding any geometry. A one-hop external owner
can cull disjoint lots and vegetation before native construction; exact
triangle intersection still determines which whole occurrences are admitted.


### Distant survey

The outer ring is generated geometry, not a sky texture, fog trick, or
tiled replica. The same two-worker pool surveys up to 36 aligned 2 × 2
sectors. Each sector shares one street/parcel survey across four pages.
The camera sees just the requested square minus the native detail pages.
Cross-border native owners displace their matching survey draws by stable
ID. Inspecting, picking, framing and directional shadows still use the
foreground. Existing geometry buffers survive a lateral move when the
packet and visibility mask are unchanged.

The [projection](../../../asset-packs/generation/core/horizon.ts) keeps
the same terrain edge samples, water and road routes; distant buildings
use the first compatible stock recipe, not an additional full construction
or clearance proof. Far crowns are silhouettes. Fine street objects, cave
openings and decorated buildings arrive with the native window. Expect
a detail change on promotion, particularly if a tight plot needs fallback
stock. The outer ring is not a navigable or interactive world.

Beyond that square, the same worker lanes request one coarse land and
water mesh pair per centre. Samples stay aligned to a 64 m absolute grid;
a fan along each inner edge rejoins every 4 m sample, including shared
shoreline heights, normals and colours. There is no underlying slab inside
the populated window. This outermost strip approximates small features;
it cannot resolve every narrow watercourse or road. It is reused when only
time or LOD changes. It remains finite and ends at the signed world limit.

The active survey has a 24 MiB limit, also charged against the 96 MiB
frame limit. When there is space, a one-page lateral move in Wide reuses
30 or 36 complete sectors depending on alignment. Under pressure, keep
all visible cells and the terrain apron, but release redundant sector
cache entries, farthest first. This can cost additional worker requests
later. Never reuse an incomplete sector. The editor reports actual hits,
visible distant pages and time. If a detailed drawing exhausts the shared
budget select Compact, Detail only, a smaller extent or lower native
detail. A failed or cancelled request does not publish a partial window.
[Integration checks](../../../tests/integration/vector/horizon.test.ts)
compare signed shared terrain positions, normals and pigments at a river
and at a seed-only district over 700 km from the origin, reverse sector
order, and exercise native ownership masks.

#### Worker and render timing, 2026-12-14

Before the terrain extension, a two-worker run of **Metropolis**, seed
321, page (−1, 0), 3 × 3
Far, Wide, HD, Chromium software WebGL2, 1,050 × 524 canvas, used the
editor and Worker bundled directly with esbuild. Both passes showed 664
native occurrences and 112 distant pages. The initial frame charged
75.6 MiB (14.7 MiB survey); 964,810 triangles, 1,008 initial draws.
Measured times in seconds:

| Pass | Cold generation incl. ring | Ring alone | Cold scene | East generation | East scene |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 11.38 | 1.43 | 3.28 | 2.98 | 2.18 |
| B | 12.00 | 1.53 | 3.02 | 2.87 | 5.02 |

A boosted eastward handoff to (0, 0) held heading and altitude, retained
1,038 templates and reused 6 foreground packets plus 36/36 survey sectors.
The two layer timings overlap neither each other nor scene mount. The
previous measurement above used a different bundle and software workload;
the numbers show where time was spent, not a controlled hardware speedup.
Scene mount still varies substantially. The outer edge is visible when
zooming far enough out. No FPS, sustained flight or GPU peak claim.


A repeat at the same pose with the outer terrain enabled still showed
664 native objects. The coarse soil and water cost two additional meshes,
12,939 triangles and 372,740 charged bytes vs the ring alone. The frame
total was 79,667,106 bytes, 977,749 triangles and 1,010 initial draws.
Generation took 13.44 s including 1.82 s for the entire distant projection;
scene mount was 5.27 s. The shorter **Detail only** comparison used a
warm cache; its timing is not a cold baseline. Compare **Survey** as well
as **Skyline**: the gallery sky cube has to be drawn before the land,
otherwise it hides real relief beyond the nearest cube face.

#### What happens during a flight handoff

The Workers own planning, geometry, vertex colour classification and the
private clone whose transferable buffers are relinquished to the client.
The WebGL context stays with Babylon on the presentation thread. On first
load there is no prior world to fly over: that scene still mounts under
the loading screen. During flight, [WindowStream](residency.ts) instead:

1. Builds the next picking table and bounds without moving any live mesh.
   It reuses the same native templates (including thin instances) only
   when the occurrence identities and order match.
2. Uploads new meshes **disabled** and checks the camera and shadow
   variants without putting them in the current shadow list. Each tick
   targets 3 ms (6 ms while stationary), 64 checkpoints or 2 MiB, whichever
   comes first. These are soft targets: one Babylon mesh, texture or
   driver call cannot be preempted. Unfinished compilation yields.
3. Signals flight only after the upload succeeds. The same ticket,
   seam and loaded-ground guard still apply. On acceptance it switches
   the visible meshes, light bounds, picking table and camera origin
   together. Leaving flight, changing direction or an upload failure
   drops the candidate, not the displayed window.
4. Releases hidden geometries and unused materials across ticks, before
   admitting another upload. A rapid reversal cannot pile up a third
   upload. The existing 96 MiB packet limit still applies per window;
   the overlap ledger separately caps geometry, instance matrices and
   shared RGBA mip chains at twice that size. Neither figure measures
   physical VRAM, driver buffers, stage render targets or process RSS.

The preview separates generation, staging and swap-to-ready time.
Staging elapsed time includes waits between callbacks. Its CPU column
is the sum of time spent inside those callbacks, including any synchronous
driver waits. Inspect the canvas data attributes for peak slice bytes,
window upload bytes and overlap bytes. See the [focused tests](../../../tests/unit/vector-streaming.test.ts)
for cancellation, readiness, retained transforms, accounting and ownership.

**Flight probe (2026-12-14).** Metropolis seed 321, Aerial, 3 × 3 Far,
Wide, HD, two Workers, Chromium WebGL2 SwiftShader, 1,000 × 474 canvas.
From (−1, 0) hold Shift+D until loading, release and wait for (0, 0),
then Shift+A back. This tests changing windows, not sustained boosted
travel. Both projections contained 664 → 630 → 664 occurrences and
977,749 → 883,374 → 977,749 triangles. Each handoff reused six pages,
36 survey sectors and 1,038 GPU templates. An independent post-draw
scene and live-mesh readiness scan passed at both destinations.

| Milliseconds (one trace; not a hardware guarantee) | East | Return |
| --- | ---: | ---: |
| Earlier synchronous build + disposal inside draw | 480 | 852 |
| Earlier longest main-thread task | 6,688 | 1,283 |
| Worker generation wall time, staged build | 1,865 | 3,050 |
| Staging elapsed / work | 5,722 / 712 | 2,498 / 1,284 |
| Publish prepared meshes (excludes draw) | 6.5 | 4.8 |
| Publish through first ready draw | 75 | 97 |
| Longest main-thread task, staged build | 104 | 100 |
| Longest animation-frame gap, staged build | 2,638 | 135 |

798 / 958 new meshes took 90 / 144 preparation ticks. The largest
slice charged 757,872 bytes, peak overlap 86,224,266 bytes. A single
52.5 ms creation pushed one slice to 56.5 ms. The earlier trace predates
the facade UV adjustment but uses the same city, geometry, viewport and
quality. Screen readbacks were outside the timed sections. Longest-task
and animation-frame intervals are different measurements: nonblocking
test-only WebGL fences showed 16 draws still queued near the long east
gap, with no corresponding main-thread long task. The software renderer
remains a bottleneck. Staging can extend travel time to the next window
even as it reduces the synchronous spike; the ground guard stays enabled.

#### Holding a movement key (separate probe)

Releasing a key at the first loading message, as above, missed a second
pathology. With a key **held**, a camera could continually enqueue new
views of a million triangles, even while clamped to exactly the same
pose. Driver queries could then wait behind many outstanding frames.

The [WebGL2 presentation queue](pacing.ts) now polls, without waiting,
at most two fences on the existing canvas. A slow fence reduces the
queue to a single view. Camera simulation and upload work get a tick
independently of presentation. The GPU receives the latest pose when
ready rather than a backlog of stale views. Until then the pick camera
and resident origin remain those of the previous submitted draw.
Initial material queries wait for prior presentation fences to drain.
No forced finish, timeout wait, quality change or resolution reduction
is involved. Context loss discards invalid handles; WebGL1 or failed
syncs fall back to normal frame submission.

One 33.5-second Shift+D hold from the same Aerial view on the newer road
layout, before/after queue control (same seed, viewport and quality):

| Metric | Earlier staged uploads | Bounded presentation |
| --- | ---: | ---: |
| Native handoffs completed during the hold | 0 | 5 |
| Furthest logical X (start −46.72 m) | 128 m | 768 m |
| Longest main-thread task | 5,122 ms | 181 ms |
| Longest animation callback gap | 5,122 ms | 141 ms |
| Longest measured GL program status call | 3,941 ms | 58 ms |

The initial Aerial captures were byte-identical (1,996 templates and
977,893 triangles). The first worker delivery arrived after about two
seconds in the old run, but only 49 new mesh readiness checks finished
during the hold. The five new shadow passes used 13–32 ms of JS each.
These are software WebGL results, **not** displayed FPS: animation ticks
are not all rendered frames. SwiftShader still took seconds to complete
some views. This probe kept the original native edge guard and the eye
still waited 2.8–8.5 seconds per window there. Never infer seamless
boosted travel from the short JS times alone.

### Camera clearance during rapid overflight

A high free camera can now cross the native edge **without widening that
edge for gameplay**. This applies only to an exterior neighbourhood with
a complete packet-checked survey. The camera must first clear every
projected roof, thin instance and terrain bound by half a page (64 m).
It can then use a square up to ±576 m in Wide or ±320 m in Compact,
leaving a full survey page before the coarse apron. A clipped survey,
Detail only, single pages, indoor scenes and lower cameras keep the
original range. There is no extra worker, lower texture setting or
implicit LOD switch.

The camera cannot descend below clearance outside native coverage.
Discarded motion is never replayed. A still-useful worker request is
allowed to finish instead of being continually cancelled as the eye
crosses cells. A candidate whose ring is clipped or too high to accept
the current camera cannot replace the visible window under that distant
eye. The next request can catch up to the signed page under the eye
directly. It still has to build and admit the complete native window.
The free camera is a preview, not pathfinding: the horizon remains
non-pickable, non-colliding and excluded from native shadows and counts.

An edge wait is not the same as a busy JS thread. When no view needs
submitting and no presentation fences remain, a browser that offers at
least 9 ms of idle time can grant one extra normal 6 ms idle preparation
slice before the next animation tick. It never advances controls,
publishes, retries a blocked shader, or adds a draw. No timeout or
self-rescheduling loop: input, a new frame or shutdown takes priority.
The ordinary RAF slices still work without requestIdleCallback. GL calls
are indivisible, so this target is not a hard deadline.

Repeating the same 33.5-second Shift+D probe above (Aerial at 243.95 m)
gave identical initial JPEG bytes, 1,996 templates and 977,893 triangles.
The camera first reached x=768 m at 30.93 s with fence admission alone,
10.95 s with the observer sweep, and 9.82 s with the sweep plus spare-time
staging. The latter two crossed x=1,400 m at 21.98 and 17.39 s. These
are separate software-WebGL runs, not a stable hardware benchmark. Later
pages are less dense; comparing final draw counts would be misleading.

The final trace had 1,964 animation ticks, only 80 submitted views, and
11 committed windows. The longest animation callback gap was 108 ms.
The longest frame-to-frame **submission** gap was still 4.23 s at a real
loaded edge (5.44 s without spare time). The 174 idle slices generally
fit a frame, but the largest indivisible piece took the slice to 38 ms.
This exposed a separate refusal near x=3,584 m, addressed below.
Neither a responsive event loop nor a wider flight corridor guarantees
an uninterrupted route or an unlimited map budget.

#### Retaining content before cache

The signed route from (23, −6) through (25 … 28, −7) exceeded 24 MiB
because complete 2 × 2 packets also retain off-screen cells and geometry
already displaced by foreground owners. A compacted sector now contributes
its exact, already projected draws to this view, but no reusable packet.
Storage is remeasured against the live typed arrays, including their full
backing allocations. A stable spatial cutoff makes eviction independent of
worker ordering. If the visible result itself is too large, refuse the new
window as before; never partially publish or thin the active one.

A worker/gateway replay of these five Metropolis requests retained 112
survey cells per view and used at most 25,021,616 bytes for the survey
(limit 25,165,824). SHA-256 fingerprints of the native, survey and apron
metadata and typed-array contents matched all five untrimmed reference
outputs. This is an admission check, not another frame-rate measurement.

### Measuring flight stalls

Start the client with `npm run dev`, then, from the repository root with
Playwright Chromium installed:

```sh
node tools/vector-flight/probe.mjs
node tools/vector-flight/probe.mjs --buffered
node tools/vector-flight/report.mjs <path-to-saved-json>
```

Set `ORIGIN` for a different server, `FLIGHT_MS` for a shorter run (default
33,500 ms), or `OUTPUT_DIR` for an existing output directory. Set `TRACE=1`
to also record long Chrome events and thread names in a .cdp sidecar. This
adds overhead. Inspect its lost-event flag and nested scopes; a wait inside
a paint is **not** an additional interval to sum. Neither probe takes
screenshots during timing. The 24,000-sample client log only attaches with
`?flightProfile=base` or `?flightProfile=buffered`; the latter explicitly
starts in Buffered. A run missing its stop marker has to be shortened.

The route uses Metropolis 321, page (−1, 0), 3 × 3, Wide horizon, Far geometry,
HD materials, Aerial → Fly at (−46.72, 243.95, 125.44) and Shift+D. Report
arrays of durations are [count, sum, median, p95, max] in milliseconds.
RAF, render submissions and Buffered copies are separate clocks, not display
FPS. Gap counts exclude the first event. Packet rows give [x, z, visible,
adjacent, horizon]; commit rows give [x, z, elapsed staging, staging CPU,
swap]. Worker durations overlap and delivery includes scheduling. Memory
uses Chromium JS heap bytes, not total process or GPU residency.

On a Linux Chromium/SwiftShader run with the same initial 1,996 templates
and 900 × 409 drawing buffer, Direct submitted 13 draws in 31.0 s.
Their JS calls totalled 407 ms, yet the longest animation tick gap was
3,168 ms, starting **before** new pages arrived. No window swapped. Even
suspending all follow requests after the first view left a 2,807 ms gap.
In a separate Chrome trace, asynchronous presentation hints alone still
left 15 main-thread paint/readback waits totalling 26.54 s over 27.21 s.

Buffered keeps the same Babylon scene and shaders, renders to a detached
canvas, polls one outstanding WebGL fence with zero timeout and copies the
finished frame to the visible canvas. A 26.0 s prototype run reached ten
swaps (p95 RAF gap 28.2 ms) but the longest gap **between copies** was still
5.27 s. In a separate UI test, Direct and Buffered produced byte-identical
900 × 434 Aerial PNGs before flight. Over 20.0 s Buffered swapped five
windows, with 26 draws, 26 copies and a maximum RAF gap of 182 ms. The
longest gap between submissions was still 3.80 s. These are single trials;
later streets have different costs and the original view is the only
matched workload. This isolates a compositor stall on the test host,
not proof of a universal speedup, continuous motion or mobile performance.
Recheck both modes on the actual target hardware before choosing.

#### Isolating validation cost

A separate Node 22 run generated Metropolis 321, Far, x=−2 and z=−1,0,1
once (231 occurrences; 254,424 triangles). Replaying identical streams
through the two validator versions in ten alternating-order pairs gave
these median **process CPU** times across the entire three-page input:

| Check                                     | Original | Indexed loops |
| ----------------------------------------- | -------: | ------------: |
| One provider envelope scan per occurrence | 30.62 ms |       8.86 ms |
| Full worker checks on the three packets   | 50.71 ms |      31.64 ms |

SHA-256 of the results, including typed-array contents, matched in each
comparison. The same scans run at provider and worker boundaries: direct
indexing avoids a callback or iterator for every scalar on ordinary dense
typed arrays. Nonstandard views keep their original traversal. The measured
variant includes those guards and the first timed pair after a parity check.
The ten-pair CPU totals were 288 → 120 ms and 486 → 364 ms respectively.
These samples are not full window times: some payloads bypass the resolver
and some pass through it twice. No validation was skipped and no extra
per-vertex work runs on the UI thread.

#### Timing a full handoff

Run `node tools/vector-flight/probe.mjs --buffered --handoffs` to stop at
the second **copied** replacement window, independent of how many frames
have been submitted. In this mode a PNG checksum is calculated only after
the stop marker, outside the timed sample. Set `SNAPSHOT=1` to retain this
PNG as well. Compare only matching camera positions, native epochs and
checksums. Traffic crosses a real admission guard: faster machines may
receive different windows or show different views at the second swap.

Each `handoffs` entry tracks one request epoch, including cancelled or
still-running requests. Missing endpoints yield null intervals, not zeros.
`wall` is request to admitted window. Job counts, generation, validation +
clone + channel packing, delivery and receive checks are totals over jobs,
not serial durations; transport includes worker scheduling and browser
delivery. Never add those overlapping sums to wall time. `stage` covers
incremental retirement, allocation, driver drain and material readiness up
to a prepared candidate. `stageWork` counts only CPU-side calls to advance
it. Upload milestones refer to **submission**, never GPU completion.
`activation` waits for and includes the origin/lease swap; `submit` ends
after the first render call. `presentation` lasts until its completed
fence and copy into the visible canvas; `total` measures that first copy
from request. A copy is not proof of when a monitor refreshed. Direct has
no equivalent receipt, so its copy-based intervals remain null.

`checkpoints` marks the first logical eastbound crossing of each 128 m
boundary. `held` and `heldMs` sum the **observed time of clipped ticks**,
including partially clipped segments and their scheduling delays. They
are not wall time spent in a blocking call. `copied.eye` follows the
submitted camera of the copied epoch; `after.eye` can be newer. To test
the report, run `node --test tools/vector-flight/report.test.mjs`.

On the route above, one Buffered Chromium/SwiftShader run on this branch
produced the following times in milliseconds. The last two columns measure
the GPU queue and copy after first submission, and request to first copy.

| Page | Packet wall | Staging | Activation | Submit | Presentation | Total |
| ---- | ----------: | ------: | ---------: | -----: | -----------: | ----: |
| 0, 0 | 1,659 | 2,075 | 21 | 34 | 421 | 4,210 |
| 4, −1 | 1,730 | 1,606 | 19 | 47 | 1,790 | 5,191 |

The first window used 19 jobs. Worker urban stages totalled 2,466 ms
of 2,698 ms generation across two workers. Main-thread admission checks
totalled 20 ms. Only 472 ms of the 2,075 ms staging interval was spent
in upload/retirement calls, with the rest split across presentation ticks.
The first new frame showed x=512 m over a window centred at x=64 m; the
next guard at x=640 m left little time for the second window.

Across three runs to x=896 m, elapsed time was 8.46–8.70 s including
2.99–3.14 s in clipped ticks. An extra idle upload slice behind a fence
gave 8.48 s; batching disposal gave 9.02 s. Neither was retained. These
five runs copied the same nonempty 900 × 409 PNG at x=640 m. A longer
velocity forecast skipped a swap and changed the rendered route; it
needed 30 jobs for the first request instead of 19. Its first new frame
took 7.07–8.57 s with variable load. Reaching a waypoint sooner is not
enough if distant content stays stale. None of these experiments changes
normal flight, the native guard, the admitted radius or geometry.

#### One predicted packet (Buffered experiment only)

Open `/generation.html?flightProfile=buffered&flightWarm=1` to enable the
experiment. Use the Metropolis route above; remove `&flightWarm=1` and
reload for the Buffered control. Direct, ordinary Buffered and the normal
editor URL are unchanged. The equivalent CLI is
`node tools/vector-flight/probe.mjs --buffered --handoffs --warm`.

On a high, fast flight (>128 m/s), project velocity to the **existing**
survey guard. If within 1.25 s and a validated window is still staging,
a two-worker gateway may spend one idle slot building the expected next
centre. This is one native CPU packet, not a new GPU window, apron or
source of coverage. Charge one worst-case page (16 MiB) against the
candidate's 96 MiB resident budget; worker transport, old-window overlap
and GPU budgets remain separate. The normal request still owns the light,
external owners, survey, safety checks and swap. A miss is discarded;
turning before completion can retire a worker and cost more than no hint.
`forecast`, `forecastReady`, `forecastUsed` trace the attempt, its cost and
whether the next request got a hit. This cost is outside demand job totals.

Two reversed-order pairs in Linux Chromium/SwiftShader, seconds since
Shift+D except for the clipped time through x=896 m:

| Trial | First copy | Second copy | Reach x=896 m | Clipped through x=896 m |
| ---- | ----: | ----: | ----: | ----: |
| Warm A | 4.418 | 8.624 | 8.484 | 2.991 |
| Control A | 4.350 | 10.124 | 9.162 | 3.716 |
| Control B | 4.453 | 10.990 | 9.641 | 4.083 |
| Warm B | 4.660 | 9.649 | 9.178 | 3.662 |

Each warm run reused a 4,769,524-byte packet for (4, −1). The second
request to admission fell from 2.075 to 1.649 s and 2.407 to 1.879 s.
The first replacement appeared **68 and 207 ms later**, with differences
already present before speculation began. Both replacements matched
submitted poses, triangle counts and packet bytes; the second copies
matched the same x=640 m PNG checksum. One additional control hit a
harness timeout before the second copy and yielded no complete sample.
These are observations from a short fixed route, not proof of a speedup
on arbitrary paths, graphics devices or mobile hardware.

#### Rechecking the forecast against a matched control

Start the same build once. Keep the Chromium build, device, map, quality
and viewport fixed; run a fresh browser for each trial. Alternate control
and warm order across pairs. The probe stops at the second copied
replacement and records the renderer when `--peak-heap` is supplied.

```sh
OUTPUT_DIR=./control node tools/vector-flight/probe.mjs --buffered --handoffs --peak-heap
OUTPUT_DIR=./warm node tools/vector-flight/probe.mjs --buffered --handoffs --peak-heap --warm
node tools/vector-flight/compare.mjs ./control/flight-*.json ./warm/flight-*.json
node --test tools/vector-flight/*.test.mjs
```

Create the output directories first and keep one trace per directory.
The comparator rejects incomplete captures and does not award a speedup
for a different route, geometry count, renderer or second copied PNG.
It reports elapsed time from the launch of movement separately from
request-to-first-copy for each matching route. The optional memory number
is the maximum observed renderer JavaScript heap, sampled at roughly
100 ms plus the endpoints. It is not process RSS, worker memory, VRAM or
a guaranteed high-water mark: garbage collection and frames which do not
run can change the sampled peak. Use it alongside latency, not in place of
process and GPU measurements on the target device.

Six fresh Chromium/SwiftShader runs on the same Metropolis route (AB, BA,
AB) copied the same 900 × 409 PNG at x=640 m. The first two replacement
poses and mesh and triangle counts matched within every pair. Figures
below are seconds from starting the flight and MiB of observed JS heap,
not measurements from the user's GPU.

| Pair | First copy, control → warm | Second copy, control → warm | Peak JS, control → warm |
| ---- | -------------------------: | --------------------------: | ----------------------: |
| A    |              4.165 → 4.188 |               8.856 → 8.789 |           231.6 → 275.3 |
| B    |              4.156 → 4.097 |               8.692 → 8.363 |           265.3 → 235.2 |
| C    |              4.808 → 4.741 |              10.038 → 9.524 |           238.3 → 275.2 |

The paired median gain was 0.329 s at the second visible copy. At that
handoff packet admission improved by 0.103–0.585 s, but the complete
request-to-copy gain ranged from 0.094 to 0.669 s. The first visible
replacement barely moved, and sampled memory rose in two pairs. This
supports keeping the forecast opt-in on the experiment branch, not
enabling it in the normal viewer. Retest on the target GPU and include
sharp turns (forecast misses) before considering promotion.

A separate warm-first verification using the committed probe recorded the
same second copied PNG, with second copy at 10.075 → 9.198 s and sampled
heap at 231.0 → 231.7 MiB (control → warm). It used the renderer reported
by Chromium CDP, not a second WebGL context. Do not pool this pair with
the earlier three: the memory instrumentation and test ordering differ.

On Linux, wrap each command in
`python3 tools/vector-flight/linux-pss.py node tools/vector-flight/probe.mjs …`
to also sample the browser process tree from readiness until the second
copy. It writes `process-pss.json`. PSS apportions shared pages instead of
counting the same mapping in full in each process. It includes Chromium's
native resident memory, not the Node runner or dedicated VRAM; inaccessible
or partial samples are omitted.

In one further matched A/B pair with this sampler, the second copy took
9.998 → 9.272 s and sampled browser-tree PSS peaked at
1,266.4 → 1,369.3 MiB (49 / 43 full samples, six processes at each peak).
The same figure was copied, but this is a **0.726 s gain with 102.9 MiB more
observed resident memory** on this software renderer, not a low-cost
general win. Keep normal generation unchanged.

#### Does draining the previous window before using both workers help?

Run `node tools/vector-flight/report.mjs ./warm/flight-*.json` on a
two-handoff trace. Each handoff reports `nextDuringRetire` (commit through
completion of the outgoing mesh sweep) and `nextDuringPresent` (first
render through first visible copy). These count later epochs’ completed
page decodes and sum their packet bytes, not live memory or peak worker
occupancy. Their intervals can overlap: do **not** add them. A missing
end marker gives `null`, not zero. Forecast and cache hits are not new
demand-page decodes.

A discarded experiment kept the first native worker running, releasing the
second only after the outgoing mesh and material sweep. Both variants used
the one-page forecast, Buffered HD, Metropolis 321, two workers and Linux
Chromium/SwiftShader. Fresh browsers ran gated first in A and last in B.
Both handoff poses and workloads matched (883,518 then 734,584 triangles);
all four second copies had identical 900 × 409 PNG bytes.

| Pair | Config   | Second copy (s) | Second request → copy (s) | Clipped (s) | Peak browser PSS (MiB) | Next pages during second presentation |
| ---- | -------- | --------------: | ------------------------: | ----------: | ---------------------: | ------------------------------------: |
| A    | Forecast |           8.508 |                     4.695 |       2.789 |                 1325.5 |                          5 / 15.0 MiB |
| A    | Gated    |           9.598 |                     5.469 |       3.984 |                 1291.5 |                           2 / 8.5 MiB |
| B    | Forecast |           9.930 |                     5.702 |       3.724 |                 1274.6 |                         20 / 21.8 MiB |
| B    | Gated    |           9.801 |                     5.798 |       3.912 |                 1301.8 |                           2 / 8.5 MiB |

The gate reduced successor receipts during each retirement from one to
zero. But second request → copy **and** clipped time worsened in both
pairs. PSS moved in opposite directions (−34.0 / +27.2 MiB). Reject
the gate. Do not infer savings from fewer overlapping replies. Two startup
timeouts and one renderer crash before readiness were excluded; the four
complete trials used a prebuilt bundle, releasing the build process before
launching Chromium 134.0.6998.35.

On these two forecast controls the second request spent 1.684 / 1.934 s
admitting the window, 1.273 / 1.509 s staging, and 1.669 / 2.179 s from
submission to the copy. The last interval is a wait for presentation on
software WebGL, **not** a GPU timer. Decoder time summed to just 29 / 23 ms.
Urban work accounted for 2.148 / 2.336 s of 2.330 / 2.580 s of aggregate
worker build time on demand pages reporting the urban stage; worker times
overlap and are not additive with wall time. The forecast was the same
4,769,524-byte page in all runs. Neither PSS nor packet traffic establishes
that retained forecast buffers caused the peaks.

#### Native planning vs. lot stock

Run this opt-in diagnostic from the repository root (no browser needed):

```sh
npx vitest run --config tools/vector-flight/native.config.mjs
```

[The probe](../../../tools/vector-flight/native.perf.mjs) calls the public
generator on the second destination above: Metropolis 321, LOD 2, all nine
native pages around (4, −1), centre first. It bypasses the browser page
cache, forecast, external owners, horizon and GPU. The same session runs
three serial passes. A fresh session with timers bypassed checks the count
and SHA-256 over ordered pages, IDs, transforms, mesh parts, positions and
indices. This covers geometry, **not** materials or displayed pixels.

One Linux Node 22.16.0 run (milliseconds summed over the window):

| Pass | Urban | Streets | Frontages | Lot resolver | Resolver / urban |
| --- | ---: | ---: | ---: | ---: | ---: |
| First | 5341.0 | 61.6 | 249.4 | 4790.8 | 89.7% |
| Repeat 1 | 1653.7 | 34.3 | 59.8 | 1417.3 | 85.7% |
| Repeat 2 | 1744.4 | 30.5 | 55.8 | 1514.5 | 86.8% |

Every measured pass made 321 lot resolver calls and matched the reference
(1,077 occurrences, geometry hash prefix `9d7f77fe6a57`). All columns are
within **Urban**, not additional costs. The remainder includes road meshes,
slot subdivision and placement checks. The `NATIVE` rows give counts and
inclusive time by class: resolution includes template lookup, provider
construction, validation and failed attempts. It is not a count of cache
misses. First use can include lazy imports and compilation. These serial
times are not browser handoff latencies.

#### Template pressure experiment

The native probe above now also counts **all** serial template lookups,
not only the 321 lot requests. With 96 distinct keys in 1,349 lookups per
pass, plain LRU was evicting a sequence of small fixtures to admit a single
large template. On byte pressure only, the [candidate](../../../asset-packs/generation/resolver/cache.ts)
drops the highest charged bytes × squared recency rank (newest = 0).
Count pressure still uses LRU. The ceilings remain **16 MiB / 256** per
resolver. No change to keys, parameters, generation, detail or draw distance.

| Native pass | LRU hits / misses / evictions | Weighted hits / misses / evictions |
| --- | ---: | ---: |
| First | 1,252 / 97 / 16 | 1,253 / 96 / 8 |
| Each of two repeats | 1,281 / 68 / 68 | 1,320 / 29 / 29 |

On both repeats, the 29 remaining misses were buildings. Peak template
charge was 16,769,908 → 16,768,210 bytes. The two serial repeats spent
977 / 894 → 188 / 183 ms inside cache misses, not browser frame times.
All passes matched
the 1,077-occurrence native checksum above. A separate payload check also
matched 90 page results (nine pages, direct and reverse; Metropolis 735
and 9355, Opposite banks 167, Highland grotto 817 and Seed only 372),
including typed-array contents. Cache charge is **not** process memory:
evicting a template does not release arrays still used by a scene.

Browser: compare `d14a8614ac` and this policy, both with forecast on.
Use `python3 tools/vector-flight/linux-pss.py node tools/vector-flight/probe.mjs --buffered --handoffs --peak-heap --warm`
with a fresh output directory per run. Local minified esbuild bundles,
Chromium 134 / SwiftShader, Buffered HD, Metropolis 321, geometry 2,
extent 1, horizon 5. Four fresh-browser pairs, order AB BA BA AB (A = LRU).
The first two pairs preceded the optional residency observer and defensive
empty-map checks; all four used the same ranking, with no browser observer.
Same poses, 883,518 then 734,584 triangles, second 900 × 409 PNG SHA-256
`226acab2087a87f884bf774feed84ce11af9944b58b627c903f0426c3534f613`.
The separate saved-image verification is excluded.

| Median | LRU | Weighted |
| --- | ---: | ---: |
| Generate → ready (s) | 12.492 | 12.650 |
| Initial packet (s) | 6.692 | 6.595 |
| First replacement request → packet (s) | 1.652 | 1.933 |
| Flight start → first copy (s) | 4.028 | 4.142 |
| Second replacement request → packet (s) | 1.736 | 1.068 |
| Flight start → second copy (s) | 8.386 | 7.785 |
| Movement clipped (s) | 2.674 | 2.166 |
| Sampled peak browser PSS (MiB) | 1,311.2 | 1,307.1 |
| Sampled peak JS heap (MiB) | 233.7 | 254.0 |

The second copy and clipped time improved in every pair, **but the first
replacement packet was slower in every pair**. These are route timings,
not FPS or proof that boundary waits are gone. Keep this experimental:
check first-handoff reuse and longer flights before adopting the policy.

#### PBR setup in the overlapping scene

A camera can be looking at the previous window while the replacement's
disabled draws are being attached. In Babylon 8, changing many PBR
properties on each new material can repeatedly visit every submesh
in that scene. Use Babylon's **per-material** atomic update during
[finish construction](materials.ts), before any user has bound that
material. Existing finishes, the active camera and the shadow list stay
live. A failed setter disposes only the fresh material; the normal lease
sweep still owns any shared texture. The upload budget and readiness
barrier are unchanged. The [regression test](../../../tests/unit/vector-streaming.test.ts)
also checks retry and texture sharing. In a small NullEngine diagnostic
with 1,000 existing draws and 96 distinct concrete finishes, the number
of submesh material lookups fell from 939,424 to 402,624. That is not a
measurement of real frame time.

Reproduce the route with a fresh `OUTPUT_DIR` per run:

```sh
SNAPSHOT=1 python3 tools/vector-flight/linux-pss.py node tools/vector-flight/probe.mjs --buffered --handoffs=4 --peak-heap --warm
```

The original `--handoffs` still stops after two copies. The four-copy
run loads Metropolis 321 (HD, geometry 2, extent 1, horizon 5) and holds
Shift+D from Aerial at page (−1, 0). The renderer was Chromium 134
SwiftShader on Linux. The control used `005ac67` with the same probe.
Compare only within each pair: both arms of the second pair additionally
timed PBR construction and setup on cache misses. The clocks include
scheduling and garbage collection. Nine logical CPUs were shared with
other work; these runs were under contention, not a hardware benchmark.
Both bundles in a pair had byte-identical generation Workers.

**Archive only.** A = stock setup; B = per-finish batching. This patch
is enabled only on its own experiment branch. Do not enable it in the
default viewer on these results. Run order A1, B1, B2, A2 with fresh
processes. [Paired raw samples](../../../tools/vector-flight/atomic-pbr.json)
include the window inventories, poses, transfer bytes, per-window times,
GL counters and peak-memory sample counts. The four windows used 630,
1,104, 1,272, 1,475 native objects; the final 900 × 409 PNG and all four
inventory signatures matched between arms. The signature covers IDs,
class, provider, pose and part names in native, surrounding and apron
instances; it is a workload check, not a byte hash of every vertex.

| Elapsed seconds unless marked | A1 | B1 | A2 | B2 |
| --- | ---: | ---: | ---: | ---: |
| Generate → ready | 44.866 | 48.345 | 27.113 | 48.577 |
| Start → fourth visible copy | 36.849 | 35.317 | 46.012 | 30.678 |
| Packet → copy p50 / p95 | 6.687 / 11.451 | 4.791 / 11.389 | 7.835 / 11.092 | 4.590 / 8.664 |
| Clipped per swap p50 / worst | 4.345 / 11.084 | 4.787 / 8.529 | 7.931 / 12.203 | 4.988 / 5.944 |
| Clipped total through four swaps | 24.534 | 23.998 | 33.831 | 19.364 |
| Four packet → prepared intervals, summed | 17.194 | 15.487 | 21.706 | 11.838 |
| Active upload pump time, summed | 8.347 | 7.379 | 11.662 | 5.664 |
| Input tick gap p50 / p95 (ms) | 16.6 / 41.4 | 16.6 / 37.5 | 16.7 / 60.9 | 16.6 / 44.2 |
| Sampled browser tree PSS (MiB) | 1137.6 | 1138.9 | 1135.3 | 1295.5 |
| Sampled JS heap (MiB) | 273.6 | 284.8 | 279.1 | 263.7 |

Nearest-rank percentiles, four windows per run (p95 = max). A clipped
tick contributes the interval since the previous tick through publication;
the successor after the fourth commit is not charged. PSS is proportional
resident memory of Chromium descendants, sampled every ~250 ms from
ready until the probe reports the last copy, six processes at all peaks.
No Node, dedicated VRAM, or per-process breakdown. Heap is main-page
sampling during the flight, not total memory. The 1-minute system loads
rose from 9.85 to 16.41 across the first pair and 8.88 to 17.82 across the
second. A lower warm-route time is not evidence of a better cold start.

For attribution, only in pair 2, sum the intervals around
`new PBRMaterial` and from its return to cache insertion, on misses only,
between `packet` and `uploaded`. For 584 new finishes per arm, the setup
part was 2.798 → 0.544 s. It accounts for 2.253 s of a 9.868 s stage
difference, **not** the whole gap. Even the unchanged constructor varied
from 3.787 → 1.863 s. It also traverses existing submeshes; scheduling,
collection and concurrent scene population were not isolated. None of
these timers ran in pair 1, so do not backfill that pair's attribution.

Additional diagnostic counters wrapped WebGL2 calls in both arms during
measurement, not in normal rendering. All four reports agree on call
counts. Program links per window were 3, 3, 0, 1 during prewarm. No
`compileShader`, `linkProgram`, `texImage2D` or `bufferData` appeared
from prepared through first render submission. This does not time
previously enqueued GPU work: several more seconds elapsed between
submission and visible copy on the software renderer. The ordinary probe
replays the route without these extra GL, identity and setup hooks.

Before adopting, repeat on a quiet host in both orders with identical
instrumentation. Compare PSS by renderer/GPU/utility role, work and
submeshes per constructor, start latency, and the actual first visible
copy. Keep builder quality, preload, cache and page barriers fixed.

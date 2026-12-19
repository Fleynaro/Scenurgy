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

**Amusement · Garden fair** and **Amusement · Boardwalk fair** are editable
exterior examples with an existing street and one amusement point. Both
preserve the surveyed street-to-entrance dimensions. For a new plan, use
**Point** → **Object class** → **amusement-court** for exact placement. For a
surveyed location, add a single required `amusement-court` to a **District**
with **Mixed** land use and draw it to an existing public sidewalk.
A spacious, explicitly mixed modern district can also receive an optional
fair when its context and native road access support it; other districts
are not required to have one. Export/import retains both forms and uses
the same millimetre coordinate normalization as any vector drawing.

- **District sports square** (seed 151) and **Metropolitan sports esplanade**
  (seed 152) use editable city areas and existing authored collector strokes.
  Look at signed pages (-1, 0) and (1, -3), respectively, with neighbouring
  pages shown so you can follow the existing street footway into the stadium.
  No stadium or plaza object is pinned in either drawing: the provider and
  [physical access check](../../../asset-packs/generation/urban/README.md#sports-precincts)
  select one optional venue on suitable land and width.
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
- Keep a district fully inside its parent city. In **Freeway and construction
  corridor**, for example, a district east of the immediate view still
  affects a [neighbouring owner](../../../tests/integration/vector/freeway-owners.test.ts)
  when you generate page X 1, Z −1. Validation covers the document;
  Generate also checks the required neighbours.
- The dashed square marks the current page request, not a world boundary.
  Use **Page X/Z** for remote signed addresses and **Extent** for a single
  128 m page or its 3 × 3 neighborhood. The view centre chooses the middle
  page. Floor selection changes which indoor features are emphasized.
- **Validate** checks the document, not physical feasibility. **Export** and
  **Import** exchange an admitted v1 JSON vector document only. Invalid
  imports do not replace the draft. Keep a file before leaving the page;
  the map file does not include rendered geometry, camera pose or runtime checkpoints.

### Continue a drawn river

With a river selected, use **River continuation** to extend the first
vertex, last vertex or both. **Keep drawn endpoints** is the default,
including for older imports. The saved v1 line still contains only its
original points and full width. It can optionally store
`continuation: "start" | "end" | "both"` (up to 64 requested endpoints
per map). No generated points are written back to the drawing.

The native worker may add a shallow, seeded bend, starting on the outgoing
tangent. The search is up to 192 m along that tangent and is discarded if
less than 64 m is safe. It makes no promise to join a lake and never
invents a road crossing. Other water, existing roads/rail, pinned or
required sites and protected land/relief win. A blocked end remains
literal; the other end can still extend. The same choice applies in all
regional styles, on either bank and after streaming a neighbouring page.
See the [native river continuation checks](../../../tests/integration/vector/river-continuation.test.ts).

### District terrain relief

In a modern low-rise city or settlement, set **Urban relief** on a drawn
District or Context polygon to vary the native ground. The polygon must fit
completely inside a real authored host. **Auto** leaves the inherited
setting alone; an explicit **0** requests flat terrain. High density and
protected water or major streets still constrain it. A saved District with
an explicit `urbanRelief` value now takes effect under those rules; older
builds accepted the value without applying it. Districts without the field
are unchanged. See [the terrain rules](../../../asset-packs/generation/terrain/README.md).

### District land use

Draw a City, Settlement, District or Context area in an exterior plan. Select
**Local context → District land use**. The Global context sets the exterior fallback.

| Mode | Meaning |
| --- | --- |
| Auto / inherit | No field is saved. The wider authored value, if any, still applies. |
| Mixed / default stock | Explicit neutral override. Normal generation applies here even inside an exclusive parent. |
| Residential | A residential district, not an automatic depot reserve. |
| Industrial | A land programme for non-domestic stock, not an instruction to place a refinery. |
| Transport & workshops | A service district where compatible transport or workshop sites may be surveyed. The label does not guarantee a depot. |

The JSON field is `context.landUse` with values `mixed`, `residential`, `industrial`
or `service`. No `auto` token is stored. The existing `industry` number (Industrial
activity intensity), density and materials remain separate. Existing files are
unchanged when this field is absent. Points, roads, water outlines and indoor
contexts cannot change the land programme.

A higher-priority or narrower applicable district can change the result. Unresolved
equal-rank disagreements are conflicts, not an authoring-order tie break. Site
admission checks the physical footprint against the winning contours, including
small interior exceptions that the footprint corners would miss. Sharing a boundary
is not an overlap.

This control is read by participating automatic residential and transit placement
rules. It is not a universal exclusion rule for every labelled facility and does not
rewrite explicit object pins, the road geometry, water, slopes or the dedicated
industrial-intensity eligibility for thermal/refinery sites. A permitted transport
site must still fit and connect safely; unfit ground can stay undeveloped.
See the [authoring and footprint regressions](../../../tests/integration/vector/urban-land-use.test.ts).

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
- Start with **Far** geometry for a neighbourhood. Choose **Near center ·
  Mid neighbors** to inspect the centre of an exterior 3 × 3 window in Near
  detail. This explicit option keeps the eight adjoining pages and outside
  dependencies at Mid, leaves the authored map and horizon controls alone,
  and moves the Near tier with the flight window. Ordinary **Near** always
  requests Near for the entire window. If that window exceeds its resident
  budget, the editor suggests the mixed mode or **Single page** and keeps
  the last good view. An owner outside the window contributes a whole
  occurrence only if its geometry reaches into the window. Out-of-budget
  requests never silently thin the plan. Pan the map for a remote start or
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
  In exterior **Fly → Single page → Detail only**, if the actual Near
  observer packet is too large, the worker can try the same signed page
  once at Mid, with Mid outside-owner geometry and the normal validation
  and memory caps. The old view stays mounted until the new page is
  admitted; the caption identifies Mid and the next handoff still starts
  at Near. Cancelling or reversing cancels this attempt as usual.
  Ordinary **Generate**, multi-page, horizon and other failures retain
  their existing strict behavior; a refused Mid still stops at the edge.
- **Hour** samples the outdoor sky and sun. In the preview, **Eco**,
  **Standard** and **HD** are separate from geometry: they change GPU
  sampling and material quality on the same Worker result. Use **Expand**
  for a larger canvas. The details below the canvas show page/owner counts,
  transferred buffers and metadata, worker time, scene setup and draws.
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

The [mixed authoring matrix](../../../tests/integration/vector/editor-mixed-water-relief.test.ts)
uses the board's real feature creation path and a JSON import round-trip. Two held-out
seeds resolve separate Russian and American cities, different district contexts and
two oblique authored river strokes. Reversing feature order and signed page demand
retains the mesh and support hashes. Switching only the Russian quarter's authored
relief leaves western stock and both clipped water surfaces unchanged; actual native
triangles and driver ground prove the wet/dry, finite endpoint and seam checks. This
is a native generation check for literal endpoints, not the optional continuation
mode above or a browser smoke test.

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
openings and most decorated buildings arrive with the native window. Expect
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
   For the same document with a horizon, the first camera/shadow checks go
   to visible, large **incoming buildings**, nearest envelope first. On
   readiness a whole building can visually replace its exact signed survey
   index range, even before other shaders or the crossing are ready. This
   borrows already-uploaded meshes, up to five owners, 48 extra draws and
   32,000 triangles. No additional page, builder, buffer or GPU fence.
   The transient meshes are not pickable or collision authority. Cancel
   restores the original draw ranges; commit returns the meshes to native
   space. The Worker still generates and validates the whole request first.
   Canvas `data-preview-facades` counts pending substitutions. After commit,
   `data-early-facades` and `data-first-facade-ms` report eligible swaps
   and time from staging start to the first substitution (not a frame-time
   guarantee or an end-to-end generation measurement).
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
window upload bytes and overlap bytes. Native tree bark/spray atlases share
scene storage only when their original 256 × 256 encoded RGBA bytes and
alpha-test sampler settings match exactly. A bounded weak index proposes
candidates; it does not identify a texture by hash alone. UV, material
tint, ownership, geometry, and packet allocation/transfer accounting
never change. Staging and retirement use the same scene image keys;
Babylon keeps the canonical bytes to rebuild after context loss.
The World canvas reports the active surface mip ledger as
`data-window-surface-texture-bytes` and the repeated foliage bytes avoided
within that window as `data-window-reused-foliage-texture-bytes`.
Neither counter measures VRAM, traffic, generation latency, or FPS. See the [focused tests](../../../tests/unit/vector-streaming.test.ts)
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

### Timber Merchant Town

In **Example**, choose **Timber Merchant Town** and click **Generate**.
Compare **Street** and **Aerial** at seed 1877, then **Edit map**, set seed
4247 and regenerate. **Era → Medieval** governs eligibility; **Building
tradition → Timber merchant (medieval)** enables the trade frontage rules.
The inn and well are editable requirements; the remaining rows are planned,
not copied from a scene. Changing the well's class to `bench` demonstrates
the period conflict and selects its source. [Reference and current limits](../../../docs/MEDIEVAL_SETTLEMENTS_HANDOFF.md).


### Experimental Horizon entrance charts

The optional House entry table uses the existing Horizon owner mesh,
material and vertex layout. WebGL2 with derivatives and enough sampler
capacity binds one raw nearest, non-mipmapped linear texture per active
owner via Babylon's per-submesh hard bind, not per House. The same scene
material can draw different owners. Reused meshes retain their atlas;
retired and cancelled staging textures are collected by the surface
sweep or scene disposal. No repeated driver retries are made.

To inspect the experiment, open **generation.html?horizonEntries=1**,
select an exterior map (for example *Snowbound neighbourhood*), and keep
Horizon on *Compact* or *Wide* before generating. It affects supported
distant house fronts only. Omit the query and reload to return to the old
grid; export an unsaved draft before reloading. Only one exact value
of 1 opts in. Unknown or repeated values stay off, and the setting is
not saved in the map or browser preferences.

The editor owns the mode for its lifetime. The worker session validates
and echoes it in each stamp, and the opt-in horizon sector/apron cache
namespace is separate even for the same document revision. The diagnostic
canvas attribute data-horizon-entry-atlases reports real scene atlas
leases only in opted-in previews. Zero is possible for a window without
eligible houses or supported hardware.

This bounds live plus staging atlases to 128 textures / 294,912 texel bytes
in one scene; the window and overlap ledgers also charge the actual sidecar
once by identity. Counts do not estimate browser/driver overhead. A cap,
unavailable texture or unsupported GPU leaves the ordinary repeating
grid with the original width and UV. Only exact or locally known guard
records prevent false doorway glazing, so legacy mode has no such claim.
The existing viewer uses WebGL; no WGSL renderer is implemented for this
experiment. The optional branch integrates both the horizontal span and
the per-row footprint before changing glass coverage; it does not change
daylight, trim shading, row heights or the ordinary non-House optical
profile.

### Foreground grass on admitted garden-home soil

[Display-only clumps](blade-field.ts) sit on the measured turf of ungraded
modern Russian private homes. The field follows the camera in absolute 8 m
cells. Standard, HD and Ultra use the same geometry on Near and Mid; Eco,
Far, winter, snow, a zero local plant/detail budget and a distant aerial
view do not add this layer. Static garden shrubs and the worker vegetation
remain independent. This is not a general scatter over arbitrary terrain,
hillsides, public pavements or terrain colliders.

The [planner](blade-plan.ts) retains a three-by-three maximum. Within a
cell, at most 768 transforms reuse one template of six curved blades,
an envelope of 124,416 triangles and 457,380 bytes for all nine cells
before frustum culling (typed streams only, excluding GPU/driver overhead).
The aperture is kept clear. Planting can continue into an adjacent garden
only over touching, level turf; the process never changes the page data.
[Checks](../../../tests/integration/vector/native-sprigs.test.ts) include
the two neighbouring plots across the river-town owner-row seam.

Activation sorts pending cells by camera proximity. The presenter checks a
**soft** 3 ms dispatch budget after every 128 candidate positions, with at
most two tile uploads per visible pass. The last Babylon submission and
first material compilation are not time-bounded. New land or a jump
discards stale work; moving across an adjacent tile keeps the overlap
and any still-relevant partial survey. Camera motion inside a resident
cell never resubmits tuft buffers.

The foreground lawns of Russian compact houses vary in two distinct
world-space fields: how many shoots take root and how far they have grown.
The actual paving and drive clearances lower the cut, while fenced edges
can stay rough. A seam between adjoining lawns is not a walkway.
This redistributes the available six-leaf tufts inside the existing
8 m tile limit; it adds no layer, texture, upload type or collision.

Panel apartment lawns use the same cells and dispatch quota, not another
scatter pass. Signed modern Russian slab courts can be flat (`:paving`)
or graded (`:terrace`). The latter trace each shoot back to a real
upward soil triangle before shearing the root fan onto its measured
bearing. A retaining wall, orphaned bed, or cropped-away building never
qualifies. For a graded example choose **Kama hillside gardens**, page
**X 1, Z 1**, and bring the Standard camera down beside the entrance
at x≈225, z≈143. The close-range blades have no separate collider.
Nearby
leaves are trimmed to 56% of the untended height, with a 4.3 cm floor; their horizontal extent
still has to clear the kerb, landing, path, furniture and independent
path-light bases. Existing lower-frequency foliage remains visible outside
the immediate camera halo. [Native checks](../../../tests/integration/vector/native-panel-blades.test.ts)
reconstruct leaf positions beside real one- and two-entrance apartments
and exercise a second automatic city, winter and district opt-outs.

### Render-only pairs on planted apartment terraces

In the Near and Mid foreground, [terrace views](terrace-views.ts)
submit an aligned lawn and its short continuation as a single opaque draw.
Eligibility is per signed apartment, not per street or material name.
The native triangle order, normals, linear colour, UVs, atlas and semantic
face ranges survive intact. Never bridge a stair path, a cropped end, a
different map or a transparent edge. No terrain, physical slab or
foreground root is replaced by a bounding box.

The window lease holds combined render streams only for its admitted
sources. The next window reuses the same streams if the exact immutable
strip array remains; no global batch cache owns evicted geometry.
This adds CPU-side concatenation but does not add vertices, textures or
upload bytes. It does not batch the generated grass blades. [Regression
checks](../../../tests/integration/vector/russian-terrace-views.test.ts)
compare native picks, material and world matrices, shadow bounds,
packet buffers, rebase and eviction. A lower draw count alone does not
measure a frame-rate improvement.

### Detail at an inhabited Russian town's wooded or open margin

The existing undergrowth planner can grant a small, optional permit to
an unblocked grass root. This requires dry clearance, growing weather,
modern Russian context, positive vegetation and urban detail, and no
active reservation, shrub or admitted approach. Its label costs 20 bytes
of packet metadata by the resident CPU estimator, not another mesh.
The same nine-cell foreground quota is shared with the nearby gardens.
No global scattering over terrain is enabled.

Inside these permits, **Standard, HD and Ultra** share a second growth
scale in [the foreground planner](blade-plan.ts). Broad, world-aligned
swathes vary cut height independently of cover. A primary tuft can spread
one younger runner 7.5–19.2 cm sideways into spare tile capacity, with
a separate patch field governing density and feathering the outer rim.
It never crosses a tile, creates a new draw, takes another primary's
place or widens the permit. Each runner independently rechecks the
supporting triangle, grade and full root fan. Short and tall stands can
coexist; changing the season, plant cover or detail still controls
whether the owner grants a permit at all. The camera quota is unchanged,
not the actual cost: more live tufts on a formerly sparse tile submit
more triangles and instance data within the same ceiling.

[Native soil](blade-soil.ts) indexes the original 4 m ground faces only
when an authorised patch reaches the camera. A missing or
excessively steep floor cannot support shoots. The complete root fan lies
within the existing 2.04 m undergrowth reservation and follows the
measured transverse and longitudinal gradients; its visual foot sinks
2 mm below the shared contact plane. It neither participates in physics
nor changes the surface sampler. [Checks](../../../tests/integration/vector/native-verge-blades.test.ts)
compare the actual submitted roots against the separate drive grid.

For a mixed regional map with one hill rather than a uniformly graded city,
choose **Mixed city · Western hillside quarter**, seed 30691. The signed
context is inside the Russian side and couples **Urban relief** 1 with
local **Density** 0.42. The original mixed example stays flat. In a custom
map, put a context polygon wholly inside an authored modern town; omit
Urban relief to inherit, or set it to 0 explicitly to keep that patch
flat. Terrain blends inward, so leave enough width for the graded core.

Under **Example**, choose **Russian city · Kama hillside gardens**.
Set **Preview window** to **Page X: 2**, **Page Z: 1**, then **Generate**.
Look near x≈311, z≈165 for detached houses by a
T-junction; pan east toward x≈359, z≈185 for the planted
bank. **Mixed city** shares seed 30691 but not this plan. The paired
[fringe test](../../../tests/integration/vector/native-verge-blades.test.ts)
compares a normal town's 92 m outer grading
with a compact town's 9.2 m grading (`urbanSpread: 0.08`). The inspected
tiles have 33 / 111 permissions, or +660 / +2,220 B per page. The steepest
sampled supporting plane in the compact case rises 31.78 cm/m; anything
above 32 cm/m is skipped. Mid and Near share the same placement list.
This is a dry bank check, not evidence of dense grass across the whole
terrain or a measurement of GPU frame rate.

### Lower river paths on an already connected bank

A Russian waterfront can descend from a public upper promenade to a real
lower walking terrace. The inward start is the centre of an admitted
upper bank panel with an accepted city-side gate, not a projected road
stroke or an empty plot. The water-side leg turns until it follows the
surveyed bank. Its whole footprint and ground planes are measured;
a reserve, an occupied verge, an unsupported steep face and a blocked
or disconnected approach leave natural terrain instead. Width follows
the district's riverfront strength and detail. The modest built heel
supports the paved grade rather than reshaping the river or flooding a
road. It meets the existing bevel without adding a step. This coarse
gameplay slope check is not a real-world accessibility certificate.

On **River Town** (23041) inspect native **X: 2, Z: 0**, around
**(350.59, 124.37)**, looking north along the west bank. The new physical
descent reaches the next page without a duplicate owner. Near and Mid
retain the same surveyed joints. The layout adds a reachable turning
walk, not a second bridge or a connected path to every lower riverbank.
Existing upper walks, route widths, authored water levels and bridges
retain their original ownership.

### Native building edits

The City session submits one current occurrence through [the gateway](gateway.ts)
to [the same persistent worker](generation.worker.ts). The worker validates
stock, subtracts local damage and transfers owned channels. [Packet accounting](packet.ts)
includes semantic ranges and the full backing stores. Terrain, mapped sheets,
flow fields and horizon profiles are outside this operation. A rejected or
aborted response has no authority over a live lease. Reproduce admission and
malformed-channel cases with `npx vitest run tests/integration/vector/building-walk.test.ts`.

The [breach transport](breach-packet.ts) encodes unchanged batches as
monotone indices in the submitted occurrence. The worker first checks the
entire result and transfers only rebuilt streams. The host resolves indices
against the exact ticket source and validates the full reconstructed charge.
A miss transfers zero buffers. Source data still travels to the worker in
one scoped structured clone. There is no global damage cache.

[Residency](residency.ts) keeps surviving GPU draws only for identical source
geometry, occurrence order, provider, class, ID, immutable position and yaw.
The new picking table points at the replacement occurrence. A rebase still
updates retained world transforms. Test with `npx vitest run tests/unit/vector-streaming.test.ts tests/unit/vector-gateway.test.ts tests/integration/physics/drive-residency.test.ts tests/integration/vector/building-walk.test.ts`.
The [RPG browser replay](../../../tests/browser/city-rpg.spec.ts) records
the elapsed time between contact and committed visibility on each hit.

[Interactive edits](residency.ts) may request a single initial upload slice
at job handoff, with the same step, time and transfer bounds. The first
shader query still requires a clear draw queue. If there is spare time in
the slice and the queue is already clear, no extra frame is reserved solely
for a drain. Exhaustion of the current slice revokes that clearance.
[Streaming tests](../../../tests/unit/vector-streaming.test.ts) exercise
both a busy queue and the ordinary non-interactive scheduling path.

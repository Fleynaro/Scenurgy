# Vector world generator

Choose **New world** on Home. The vector map is the input for world
generation. You can draw requirements or start from a seed, then explore
the generated scene. Use **Import** to resume an exported map.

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
  travel waits at the loaded limit on a slow or refused neighbouring job.
  Returning to a prior centre regenerates its deterministic content.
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

Only the latest complete survey is cached (24 MiB maximum, also charged
against the same 96 MiB frame limit). A lateral move reuses 30 or 36
sectors depending on alignment. The editor reports actual sector hits,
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

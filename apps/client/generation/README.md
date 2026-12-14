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

- Start with **Far** geometry for a neighbourhood. Request **Single page**
  before trying Mid/Near on a large district. An owner outside the window
  contributes a whole occurrence only if its geometry reaches into the
  window. Requests beyond the one-hop, packet or resident budgets report
  a problem instead of thinning the plan. Pan the map for a remote start or
  enter **Fly** to continue across signed page boundaries. Follow keeps the
  current window visible while it prepares the next one. A neighbourhood
  requests a new centre 8 m beyond a page edge; a single page transfers
  at the edge. There is no unloaded terrain under the moving observer:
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
three observer positions. The horizon shows the actual preview boundary;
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

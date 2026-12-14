# Vector world generator

Select **Vector world generator** on Home. This is its own Vite entry, not a
new tab inside the existing World or a migration of an old save. Choosing
**New world** still opens the existing workflow.

## Author a document

* Start with an editable example, clear it or choose **Exterior** /
  **Interior**. Changing modes creates an empty plan. Undo restores the
  previous drawing. No example name is sent to generation.
* With **Area** or **Line**, choose a role, then click the corners and finish
  with Enter or **Finish**. Drag instead for a freehand outline. The stroke
  is simplified in metres; the SVG grid never stores requirements. **Point**
  places an anchor. Escape cancels. A keyboard user can focus the board,
  move with the arrows (Shift for a larger step), add vertices with Space
  and undo an unfinished corner with Backspace.
* **Select** a shape or use the left feature list. Drag its handles or type
  coordinates. **Insert vertex** bisects an edge; at an open end it extends
  the final segment. Shift-drag pans, the wheel zooms at the pointer, and the
  three map buttons zoom or refit. X points right and +Z up. Heading 0°
  points along +Z; 90° points along +X. The file stores radians, in metres
  quantized to 1 mm. All floors use the same XZ reference.
* Leave each axis at **Auto** to inherit, or set an explicit number from 0
  to 1. Zero is not Auto. For area quotas, set an object class and count.
  Pins are exact. Object-specific context, provider and scalar controls
  are optional. The inspector never hard-wires a builder for a selected
  class. See [the public schema](../../../asset-packs/generation/contracts.ts)
  and [admission limits](../../../asset-packs/generation/core/geometry.ts).
* The dashed square marks the current page request, not a world boundary.
  Use **Page X/Z** for remote signed addresses and **Extent** for a single
  128 m page or its 3 × 3 neighborhood. The view centre chooses the middle
  page. Floor selection changes which indoor features are emphasized.
* **Validate** checks the document, not physical feasibility. **Export** and
  **Import** exchange an admitted v1 JSON vector document only. Invalid
  imports do not replace the draft. Keep a file before leaving the page;
  the editing session and undo history are deliberately not World saves.

## Generate and inspect

**Generate** requests the dashed area from a dedicated pool of one or two
module Workers. The map is the input, not the example name or a raster.
**Cancel generation** closes the current leases. An error or cancellation
does not substitute a different draft or publish a partial frame. After an
edit, **Previous result** explicitly labels the old preview as stale. Only
the most recent successful window is reused, within this tab.

* Start with **Far** geometry for a neighbourhood. Request **Single page**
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
* **Hour** samples the outdoor sky and sun. In the preview, **Eco**,
  **Standard** and **HD** are separate from geometry: they change GPU
  sampling and material quality on the same Worker result. Use **Expand**
  for a larger canvas. The details below the canvas show page/owner counts,
  transferred buffers and metadata, worker time, scene setup and draws.
* Drag to orbit, wheel to zoom and right-drag to pan. Contextual view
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

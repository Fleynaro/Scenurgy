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

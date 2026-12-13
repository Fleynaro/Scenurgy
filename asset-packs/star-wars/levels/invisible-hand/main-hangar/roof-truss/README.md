# Invisible Hand · Hangar deckhead

[Main shell and shared parameters](../README.md) · [Control domains](../controls.ts) · [Builder](index.ts)

| Carrier ceiling                                                                   | Deep rail hall                                          |
| --------------------------------------------------------------------------------- | ------------------------------------------------------- |
| ![Underside of paired longitudinal rails and four transverse beams](standard.jpg) | ![Warmer, wider deckhead with six crossbeams](wide.jpg) |

Open `/models.html?model=star-wars%2Finvisible-hand-main-hangar-truss` or use `buildMainHangarPart("truss", lod, edits)`. The root plate occupies the room's XZ rectangle at `height` and mates through the `star-wars:main.truss-seat` joint. It supplies the load-bearing faces for separate [equipment](../../../../props/invisible-hand/hangar-equipment/README.md); the rails themselves are not crane arms.

- `width`, `depth` and `height` describe the room in metres. `bays` sets the side returns. `roofPanels` distributes 5–20 rows longitudinally; eight columns span the width. The same row count sets the repeat frequency along each beam face. `beamPairs` (1–4) places twice that many crossbeams at the centres of equal intervals.
- `track` (0.14–0.36) is rail **separation** divided by room width. Each rail is half that distance from the centreline. `girder` (1.7–4.1 m) sets the individual rail width. `drop` (2.1–5.1 m) places the underside below the plating; crossbeam undersides sit 0.6 m higher. In the default room the four crane seats are at (±7, 17, ±12.6) m.
- `spots` sets 1–6 lamp pairs per available rail section, omitting positions reserved for a bogie. Fans mount directly below the transverse plates. A central harness seat is offered only when the gap between the rails clears its span. Overhead equipment uses opposed `star-wars:main.crane-seat` faces in the common ship frame.
- `soffit`, `steel`, `paint` and `frame` distinguish plate, rail, band and intake colors. `line`, `lamp` and `signal` distinguish blue guides, white work lights and amber pinpoints. See the [shared finish and inspection controls](../README.md) for seed, wear, gloss and intensity.

Individual sheet rows, slats, beam webs, straps, rail shoes and apertures carry separate surface IDs in material batches. Near adds return faces and intake details. Mid removes secondary lip and fastener detail. Far retains the ribbed silhouette and supporting geometry without the grain maps. Default near / mid / far: **5,046 / 2,358 / 1,854 triangles**, 758,788 / 273,412 / 100,116 mesh bytes, 202 contact faces. Studio views from below: eye (7, −54, 60), FOV 1.145; eye (23, −65, 81), FOV 1.105. Both target (0, 19, 0).

## Babylon HD inspection

![Structural rails seen from below](../../../review/hand-main-hangar-truss.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

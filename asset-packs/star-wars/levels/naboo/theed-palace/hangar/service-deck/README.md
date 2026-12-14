# Theed · Service deck

[Hangar](../README.md) · [Geometry](index.ts) · [Ranges and defaults](../controls.ts)

| Axial service track                | Tessellated floor                                |
| ---------------------------------- | ------------------------------------------------ |
| ![Dark axial track](reference.jpg) | ![Narrow plates and copper inlay](variation.jpg) |

Use `buildTheedModule("deck", lod, controls)` or `/models.html?model=star-wars%2Ftheed-service-deck`. +Y up, +Z along track. `bed` sits on the floor plane at the centre and mates to a vault. `aft` and `fore` match end-to-end by `span` and live track width. `pitch` is the module length. Contact is the unbroken Y = 0 structural slab; the dark rail is an inset graphic treatment, not an open trench.

`tracks` switches the strip, `railWidth` 0.9–3.5 m its span. `panelRows` 2–7 and `lanes` 1–5 per side set the grid after reserving the strip. `inset` 0.025–0.18 m controls the joint split and `pinSpacing` 1–4 m the marker pitch. `floor`, `alloy`, `brass`, `light`, `glow` and `wear` are independent coatings. Plates, pins, grilles, sleepers and rails receive different optical addresses.

Default **218 / 78 / 70 triangles** at `lod` 0/1/2. Fine markers, bars and ties drop first, then slot shadows and drains. See [checks](../README.md#evidence-and-limits).

## Babylon HD inspection

![Service track and deck seams](../../../../review/theed-service-deck.jpg)

1536 × 864 · [Camera and preset](../../../../review.json) · [Lighting, materials and measured costs](../../../../review/README.md)

# Invisible Hand · service panel

[Transfer kit and parameter reference](../README.md#controls) · [Rack construction](index.ts)

| Brass inspection recess                                            | Hydraulic wall                                                      |
| ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| ![One bronze cassette between two separate hatch dials](brass.jpg) | ![Cool four-cylinder service wall with an open vent](hydraulic.jpg) |

Choose **Invisible Hand · Service panel** in Models, or call `buildTransferPart("panel", 0, edits)`. The preview has one required back keyed to the actual wall at 39% height. The assembled bay uses the identical longitudinal margin; the parent wall supplies its backing. Fitted inserts inherit the real receiving side and curved chord stations. The [kit example](../README.md#connect-to-existing-rooms) shows how to check a replacement.

- `width`, `height`, `profile`, `pitch` and `ribSize` reserve the surface between neighbouring hoops.
- `canisters` controls the number and arrangement of half-round cartridges. A single unit occupies the middle; multiple units leave room for a dark slatted return. `recess` sets the proportion devoted to them. `reflect` reverses the panel order.
- `ports` counts individual inspection covers on each flank, `vents` sets blade count, `plateTilt` slopes the skirt in metres and `markers` sets the number of low lamps.
- `frame`, `wall`, `alloy`, `brass`, `lens`, `glow`, `wear` and `roughness` are independent finish channels. The material called `brass` can be painted silver; it does not switch the construction recipe.

A cartridge, its collars, the lock and the side dials can be distinguished by surface hits. Coarser levels progressively omit small fasteners, blades and turned collars. Default triangles: 1,034 / 574 / 386. The physical well and skirt remain the same.

## Babylon HD inspection

![Bronze rack and service hatch](../../../review/hand-service-panel.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

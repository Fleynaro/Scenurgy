# Invisible Hand · shoulder grille

[Transfer kit and parameter reference](../README.md#controls) · [Light bank construction](index.ts)

| Warm slatted bank                                               | Cool ceiling bank                      |
| --------------------------------------------------------------- | -------------------------------------- |
| ![Four separate warm-white light banks with mullions](warm.jpg) | ![Two wide cool-white banks](cool.jpg) |

Choose **Invisible Hand · Shoulder grille**, or call `buildTransferPart("grille", 0, edits)`. The receiving seat is measured from the actual shoulder tangent at 87% height. Its local +Z normal points toward the passage; the bank's back opposes that normal. Sector boundaries follow the receiving wall's angular breaks.

- `width`, `height`, `profile`, `pitch` and `ribSize` establish the available face.
- `grids` and `rows` divide it into banks. `slats` sets strips per bank, `fill` their coverage, `bezel` the surrounding margin, `bars` the mullions. Use the same structure to build a dense amber return or two large white diffusers.
- `frame`, `light`, `glow`, `roughness` and `wear` control the surround, emitter and finish. Beam spill is not simulated. A low-power glow is applied to a narrow reveal behind the principal emitting faces.

The housing, each strip and its dividers are separate pick ranges. LOD0/1/2 measure 324/196/116 triangles on the first preset. Level 2 merges each optical bank into one diffuser, but never moves the mount or its structural backing.

## Babylon HD inspection

![Lit shoulder grille](../../../review/hand-shoulder-grille.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

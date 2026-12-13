# Tankard

A coopered mug with individually addressable timber staves and binding hoops.

Gallery ID: `indoor-props/tankard`. [Builder](index.ts).

![Generated Tankard in the first preset](preview.jpg)

## Editable examples

- **Alehouse oak**: A coopered mug with individually addressable timber staves and binding hoops.
- **Fine mead vessel**: Slender dark wood and fine brass hoops.
- **Broad mug**: Low, wide staves and heavy bindings.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range     | Default | Purpose                                                                        |
| :------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius` | 36–74 mm  |      54 | Outer radius at the base.                                                      |
| `height` | 90–186 mm |     139 | Wall height.                                                                   |
| `taper`  | 0–23 %    |      11 | Narrowing toward mouth.                                                        |
| `staves` | 8–23      |      14 | Timber stave count.                                                            |
| `wall`   | 3–9 mm    |       6 | Wall thickness.                                                                |
| `hoops`  | 2–5       |       3 | Binding hoop count.                                                            |
| `band`   | 3–12 mm   |       7 | Hoop width.                                                                    |
| `ear`    | 23–60 mm  |      41 | Handle extension.                                                              |
| `grip`   | 5–12 mm   |       8 | Grip radius.                                                                   |
| `scale`  | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8     | #A26130 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8     | #693519 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8     | #B9B9B7 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 19 surface parts under `object`, including `liner`, `handle`, `stave.0`, `stave.1`, `stave.2`, `stave.3`, `stave.4`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1408 |        41376 |           19 |
|   1 |               832 |        26112 |           19 |
|   2 |               664 |        21552 |           19 |

## Native Models review

![Tankard · Alehouse oak · native Babylon HD](context.jpg)

**Tankard · Alehouse oak** · 1,408 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

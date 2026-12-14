# Saucer

A stepped saucer with a recessed cup seat, lifting rim and radial glaze strokes.

Gallery ID: `indoor-props/saucer`. [Builder](index.ts).

![Generated Saucer in the first preset](preview.jpg)

## Editable examples

- **Patterned tea service**: A stepped saucer with a recessed cup seat, lifting rim and radial glaze strokes.
- **Plain stoneware**: Deep unpainted rim.
- **Espresso saucer**: Tight seat and fine border rays.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range     | Default | Purpose                                                                        |
| :---------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius`    | 56–114 mm |      78 | Outer radius.                                                                  |
| `height`    | 13–31 mm  |      17 | Raised lip height.                                                             |
| `seat`      | 28–52 %   |      41 | Seat radius relative to the lip.                                               |
| `wellDepth` | 2–6 mm    |       4 | Cup locating shoulder height.                                                  |
| `skirt`     | 62–84 %   |      72 | Start of the outer slope.                                                      |
| `rimBand`   | 1–5 mm    |       3 | Rolled rim radius.                                                             |
| `strokes`   | 0–32      |      18 | Radial accent count.                                                           |
| `ink`       | 1–3 mm    |       2 | Painted stroke width scale.                                                    |
| `scale`     | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8     | #F9EFD6 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8     | #426086 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8     | #BE9357 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 21 surface parts under `object`, including `seat`, `locator`, `ridge`, `ray.0`, `ray.1`, `ray.2`, `ray.3`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              2336 |        66240 |           21 |
|   1 |              1184 |        36960 |           21 |
|   2 |               240 |         5280 |            3 |

## Native Models review

![Saucer · Patterned tea service · native Babylon HD](context.jpg)

**Saucer · Patterned tea service** · 2,336 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

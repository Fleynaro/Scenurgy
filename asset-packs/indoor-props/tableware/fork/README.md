# Fork

A dining fork with sprung tines, contrasting grip and fitted collar.

Gallery ID: `indoor-props/fork`. [Builder](index.ts).

![Generated Fork in the first preset](preview.jpg)

## Editable examples

- **Walnut service**: A dining fork with sprung tines, contrasting grip and fitted collar.
- **Dessert fork**: Short narrow head and pearl grip.
- **Serving fork**: Broad head with a gilded collar.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key          | Range     | Default | Purpose                                                                        |
| :----------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `handle`     | 75–162 mm |     119 | Handle length.                                                                 |
| `width`      | 11–24 mm  |      18 | Grip width.                                                                    |
| `gauge`      | 4–11 mm   |       7 | Grip thickness.                                                                |
| `neck`       | 23–62 mm  |      41 | Bare metal neck length.                                                        |
| `prongs`     | 3–6       |       4 | Independent tine count.                                                        |
| `span`       | 19–36 mm  |      26 | Width at the shoulder.                                                         |
| `length`     | 24–58 mm  |      42 | Tine length.                                                                   |
| `lift`       | 2–15 mm   |       7 | Tine upturn.                                                                   |
| `rivetCount` | 0–4       |       2 | Grip studs.                                                                    |
| `scale`      | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`      | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`       | sRGB8     | #BCBEC2 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`     | sRGB8     | #602F1E | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`       | sRGB8     | #C49758 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`     | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`       | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`     | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 10 surface parts under `object`, including `grip`, `ferrule`, `stud.0`, `stud.1`, `neck`, `shoulder`, `tine.0`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1344 |        40320 |           10 |
|   1 |               576 |        19584 |           10 |
|   2 |               224 |         8640 |            8 |

## Native Models review

![Fork · Walnut service · native Babylon HD](context.jpg)

**Fork · Walnut service** · 1,344 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

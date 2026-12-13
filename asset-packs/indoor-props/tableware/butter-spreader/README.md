# Butter spreader

A blunt table spreader with rounded paddle, contrasting bolster and flush studs.

Gallery ID: `indoor-props/butter-spreader`. [Builder](index.ts).

![Generated Butter spreader in the first preset](preview.jpg)

## Editable examples

- **Breakfast spreader**: A blunt table spreader with rounded paddle, contrasting bolster and flush studs.
- **Ivory service**: Broad rounded paddle and light short grip.
- **Rustic set**: Long wooden grip and a wide collar.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range     | Default | Purpose                                                                        |
| :---------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `paddle`    | 54–111 mm |      82 | Length of the rounded serving paddle.                                          |
| `width`     | 16–33 mm  |      22 | Width at the broad end.                                                        |
| `thickness` | 3–6 mm    |       4 | Constant thickness.                                                            |
| `rounding`  | 4–16 mm   |      10 | Plan corner radius.                                                            |
| `handle`    | 75–146 mm |     102 | Grip length.                                                                   |
| `grip`      | 15–28 mm  |      20 | Grip width.                                                                    |
| `rise`      | 7–14 mm   |      10 | Grip thickness.                                                                |
| `bolster`   | 8–21 mm   |      13 | Collar length.                                                                 |
| `pins`      | 0–5       |       3 | Decorative stud count.                                                         |
| `scale`     | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8     | #C2C2C4 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8     | #6F3B25 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8     | #C99846 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 7 surface parts under `object`, including `paddle`, `neck`, `scale`, `bolster`, `pin.0`, `pin.1`, `pin.2`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |               528 |        22176 |            7 |
|   1 |               288 |        12096 |            7 |
|   2 |               128 |         5376 |            4 |

## Native Models review

![Butter spreader · Breakfast spreader · native Babylon HD](context.jpg)

**Butter spreader · Breakfast spreader** · 528 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

# Toothbrush

A contoured handle and angled neck terminating in tufts cut to a curved profile.

Gallery ID: `indoor-props/toothbrush`. [Builder](index.ts).

![Generated Toothbrush in the first preset](preview.jpg)

## Editable examples

- **Curved bristles**: A contoured handle and angled neck terminating in tufts cut to a curved profile.
- **Travel brush**: Narrow flat topped head.
- **Comfort grip**: Wide grip and dense tufts.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key       | Range     | Default | Purpose                                                                        |
| :-------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `length`  | 81–143 mm |     114 | Grip length.                                                                   |
| `width`   | 12–24 mm  |      17 | Stock width.                                                                   |
| `height`  | 7–14 mm   |      10 | Grip thickness.                                                                |
| `neck`    | 31–64 mm  |      46 | Reach of the neck.                                                             |
| `head`    | 22–39 mm  |      31 | Brush head length.                                                             |
| `span`    | 9–17 mm   |      12 | Brush head width.                                                              |
| `rise`    | 0–12 mm   |       6 | Head lift.                                                                     |
| `rows`    | 3–5       |       4 | Tuft rows across the head.                                                     |
| `columns` | 6–12      |       9 | Clumps along the head.                                                         |
| `fibre`   | 7–15 mm   |      11 | Nominal tuft height.                                                           |
| `wave`    | 0–4 mm    |       2 | Extra fibre length at ends.                                                    |
| `scale`   | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`   | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`    | sRGB8     | #307689 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`  | sRGB8     | #D7EEEC | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`    | sRGB8     | #E87744 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`  | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`    | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`  | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 40 surface parts under `object`, including `handle`, `neck`, `head`, `grip`, `tuft.0.0`, `tuft.0.3`, `tuft.0.6`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1488 |        62496 |           40 |
|   1 |               896 |        37632 |           40 |
|   2 |               544 |        22848 |           40 |

## Native Models review

![Toothbrush · Curved bristles · native Babylon HD](context.jpg)

**Toothbrush · Curved bristles** · 1,488 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

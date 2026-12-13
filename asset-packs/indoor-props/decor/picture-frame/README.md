# Picture frame

A framed paper mount with stepped trim, individual relief pins and an optional sunrise print.

Gallery ID: `indoor-props/picture-frame`. [Builder](index.ts).

![Generated Picture frame in the first preset](preview.jpg)

## Editable examples

- **Gallery sunrise**: A framed paper mount with stepped trim, individual relief pins and an optional sunrise print.
- **Plain paper mount**: Neat thin rails and no graphic.
- **Manor print**: Wide carved frame and a deep cream mat.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range      | Default | Purpose                                                                        |
| :---------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `width`     | 181–717 mm |     368 | Outside width.                                                                 |
| `height`    | 192–832 mm |     442 | Outside height.                                                                |
| `stock`     | 15–47 mm   |      33 | Width of wooden rails.                                                         |
| `thickness` | 17–52 mm   |      29 | Distance from the wall.                                                        |
| `mat`       | 4–32 mm    |      23 | Border around paper print.                                                     |
| `steps`     | 1–5        |       3 | Nested trim mouldings.                                                         |
| `studs`     | 0–12       |       7 | Inset studs on each long edge.                                                 |
| `sun`       | 0–83 %     |      46 | Radius of the printed sun relative to paper.                                   |
| `horizon`   | 21–65 %    |      38 | Height of the lower print band.                                                |
| `scale`     | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8      | #693923 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8      | #F6E5C5 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8      | #D29B54 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 34 surface parts under `object`, including `back`, `post.-1`, `rail.-1`, `post.1`, `rail.1`, `mount`, `post-line.-1.0`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              2976 |        92928 |           34 |
|   1 |              1424 |        49248 |           34 |
|   2 |               432 |        18336 |           20 |

## Native Models review

![Picture frame · Gallery sunrise · native Babylon HD](context.jpg)

**Picture frame · Gallery sunrise** · 2,976 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

# Ladle

A deep open scoop on a rising neck with an oval wooden grip and hanging loop.

Gallery ID: `indoor-props/ladle`. [Builder](index.ts).

![Generated Ladle in the first preset](preview.jpg)

## Editable examples

- **Soup service**: A deep open scoop on a rising neck with an oval wooden grip and hanging loop.
- **Punch ladle**: Round generous bowl, long shaft and high rise.
- **Dipping ladle**: Narrower and shallower with an extended wooden sleeve.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key          | Range      | Default | Purpose                                                                        |
| :----------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius`     | 33–79 mm   |      47 | Lateral scoop radius.                                                          |
| `depthRatio` | 41–97 %    |      77 | Depth as a share of scoop radius.                                              |
| `oval`       | 71–123 %   |      94 | Scoop width perpendicular to the shaft.                                        |
| `wall`       | 1–4 mm     |       2 | Metal gauge of the bowl.                                                       |
| `length`     | 122–312 mm |     211 | Handle length beyond the scoop.                                                |
| `lift`       | 48–183 mm  |     116 | Height gain along the handle.                                                  |
| `gripLength` | 24–62 %    |      42 | Fraction of handle covered by the grip.                                        |
| `grip`       | 7–16 mm    |      11 | Grip radius.                                                                   |
| `eye`        | 5–15 mm    |       9 | Inside scale of the hanging loop.                                              |
| `scale`      | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`      | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`       | sRGB8      | #BBC3C5 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`     | sRGB8      | #804320 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`       | sRGB8      | #DEBC81 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`     | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`       | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`     | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 5 surface parts under `object`, including `cup`, `neck`, `rim`, `eye`, `sleeve`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              2312 |        47376 |            5 |
|   1 |               752 |        16896 |            5 |
|   2 |               232 |         5904 |            5 |

## Native Models review

![Ladle · Soup service · native Babylon HD](context.jpg)

**Ladle · Soup service** · 2,312 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

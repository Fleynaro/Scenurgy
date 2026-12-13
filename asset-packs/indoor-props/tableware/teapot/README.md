# Teapot

A porcelain server with swan spout, fitted lid, finial and side ear.

Gallery ID: `indoor-props/teapot`. [Builder](index.ts).

![Generated Teapot in the first preset](preview.jpg)

## Editable examples

- **Jade service**: A porcelain server with swan spout, fitted lid, finial and side ear.
- **Victorian pot**: Low belly with a tall finial and long spout.
- **Morning tea**: Plain terracotta and short spout.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range     | Default | Purpose                                                                        |
| :------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius` | 64–129 mm |      98 | Belly radius.                                                                  |
| `height` | 79–157 mm |     114 | Height to lid.                                                                 |
| `mouth`  | 38–68 %   |      54 | Diameter fraction of cover.                                                    |
| `knob`   | 8–22 mm   |      14 | Finial radius.                                                                 |
| `length` | 51–118 mm |      80 | Pouring extension.                                                             |
| `bend`   | 0–37 mm   |      28 | Spout curve amplitude.                                                         |
| `outlet` | 7–17 mm   |      12 | Mouth radius.                                                                  |
| `loop`   | 32–81 mm  |      51 | Depth of rear handle.                                                          |
| `grip`   | 4–12 mm   |       7 | Ear radius.                                                                    |
| `rings`  | 0–4       |       2 | Pinstripes on lid.                                                             |
| `scale`  | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8     | #F0DFBD | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8     | #2C6970 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8     | #B1833C | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 9 surface parts under `object`, including `pot`, `pourer`, `lid`, `ear`, `finial`, `lip`, `line.0`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              3512 |        74256 |            9 |
|   1 |              1264 |        28992 |            9 |
|   2 |               312 |         8592 |            7 |

## Native Models review

![Teapot · Jade service · native Babylon HD](context.jpg)

**Teapot · Jade service** · 3,512 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

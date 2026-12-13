# Wall mirror

An oval mirrored panel with a shaped rim, beadwork and optional radial rays.

Gallery ID: `indoor-props/wall-mirror`. [Builder](index.ts).

![Generated Wall mirror in the first preset](preview.jpg)

## Editable examples

- **Oval walnut**: An oval mirrored panel with a shaped rim, beadwork and optional radial rays.
- **Sunburst**: Circular mirror and long alternating rays.
- **Minimal hall**: Tall narrow mirror and a single dark lip.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range     | Default | Purpose                                                                        |
| :------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius` | 91–351 mm |     192 | Horizontal mirror radius.                                                      |
| `oval`   | 78–169 %  |     127 | Vertical to horizontal ratio.                                                  |
| `rim`    | 13–54 mm  |      26 | Width of the surround.                                                         |
| `stock`  | 12–33 mm  |      18 | Frame depth.                                                                   |
| `lines`  | 1–5       |       3 | Raised rim ridges.                                                             |
| `beads`  | 0–43      |      28 | Individual decorative studs.                                                   |
| `bead`   | 3–9 mm    |       6 | Stud radius.                                                                   |
| `rays`   | 0–33      |       0 | Radial spoke count.                                                            |
| `reach`  | 26–133 mm |      83 | Longest spoke extension.                                                       |
| `scale`  | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8     | #BCCDD1 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8     | #684329 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8     | #D49A51 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 36 surface parts under `object`, including `back`, `rim`, `wall.0`, `wall.1`, `silvering`, `moulding.0`, `moulding.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              6176 |       137856 |           36 |
|   1 |              2368 |        59040 |           36 |
|   2 |               320 |         8832 |            8 |

## Native Models review

![Wall mirror · Oval walnut · native Babylon HD](context.jpg)

**Wall mirror · Oval walnut** · 6,176 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

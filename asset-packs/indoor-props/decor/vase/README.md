# Vase

A hollow turned vessel with a shaped belly, drawn neck, contrasting foot and applied fluting.

Gallery ID: `indoor-props/vase`. [Builder](index.ts).

![Generated Vase in the first preset](preview.jpg)

## Editable examples

- **Celadon relief**: A hollow turned vessel with a shaped belly, drawn neck, contrasting foot and applied fluting.
- **Apothecary bottle**: Tall neck, very narrow lip, no raised flutes.
- **Gilded urn**: Wide low belly, flared neck and abundant relief.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key        | Range      | Default | Purpose                                                                        |
| :--------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius`   | 52–137 mm  |      87 | Largest radius of the belly.                                                   |
| `height`   | 131–407 mm |     243 | Vessel height.                                                                 |
| `heel`     | 31–81 %    |      56 | Diameter of the foot.                                                          |
| `waist`    | 27–71 %    |      43 | Neck width relative to body.                                                   |
| `shoulder` | 24–55 %    |      38 | Height of the widest point.                                                    |
| `neck`     | 64–86 %    |      78 | Start of straight neck.                                                        |
| `flare`    | 0–63 %     |      27 | Increase from neck to lip.                                                     |
| `ribs`     | 0–25       |      13 | Applied vertical flutes.                                                       |
| `rib`      | 1–4 mm     |       2 | Thickness of flutes.                                                           |
| `wall`     | 3–8 mm     |       5 | Wall thickness.                                                                |
| `scale`    | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`    | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`     | sRGB8      | #226876 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`   | sRGB8      | #AC9041 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`     | sRGB8      | #F1DFBE | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`   | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`     | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`   | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 16 surface parts under `object`, including `body`, `lip`, `foot`, `flute.0`, `flute.1`, `flute.2`, `flute.3`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              7900 |       153144 |           16 |
|   1 |              2408 |        50160 |           16 |
|   2 |               416 |         8448 |            3 |

## Native Models review

![Vase · Celadon relief · native Babylon HD](context.jpg)

**Vase · Celadon relief** · 7,900 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

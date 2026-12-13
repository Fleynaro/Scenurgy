# Dinner plate

Glazed plate with flat well, sloping verge and individual gilt beads.

Gallery ID: `indoor-props/dinner-plate`. [Builder](index.ts).

![Generated Dinner plate in the first preset](preview.jpg)

## Editable examples

- **Bistro service**: Glazed plate with flat well, sloping verge and individual gilt beads.
- **Baronial charger**: Wide gilt border and many medallions.
- **Utility mess**: Broad plain well with no ornament.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range     | Default | Purpose                                                                        |
| :------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius` | 81–183 mm |     133 | Outside radius.                                                                |
| `height` | 17–43 mm  |      24 | Height at the rim.                                                             |
| `well`   | 49–71 %   |      63 | Radius occupied by the flat well.                                              |
| `verge`  | 76–92 %   |      84 | Radius where the raised verge starts.                                          |
| `foot`   | 3–8 mm    |       6 | Height of the foot ring.                                                       |
| `rim`    | 1–5 mm    |       3 | Lip thickness.                                                                 |
| `beads`  | 0–40      |      24 | Applied medallion count.                                                       |
| `dot`    | 1–5 mm    |       3 | Radius of each medallion.                                                      |
| `bands`  | 0–3       |       2 | Circular pinstripe count.                                                      |
| `scale`  | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8     | #F0E7D1 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8     | #217082 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8     | #C1944D | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 29 surface parts under `object`, including `foot`, `dish`, `lip`, `line.0`, `line.1`, `bead.0`, `bead.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              4992 |       116544 |           29 |
|   1 |              2016 |        53232 |           29 |
|   2 |               336 |         7680 |            5 |

## Native Models review

![Dinner plate · Bistro service · native Babylon HD](context.jpg)

**Dinner plate · Bistro service** · 4,992 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

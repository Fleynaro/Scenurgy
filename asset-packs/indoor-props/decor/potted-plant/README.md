# Potted plant

A planted ceramic pot with veined foliage, arched flower stalks, layered petals and visible soil.

Gallery ID: `indoor-props/potted-plant`. [Builder](index.ts).

![Generated Potted plant in the first preset](preview.jpg)

## Editable examples

- **Window geranium**: A planted ceramic pot with veined foliage, arched flower stalks, layered petals and visible soil.
- **Shade foliage**: Broad arching leaves without blossoms.
- **White daisies**: Slender leaves, tall stalks and close-set white petals.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key       | Range      | Default | Purpose                                                                        |
| :-------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius`  | 49–147 mm  |      92 | Pot radius at rim.                                                             |
| `height`  | 78–239 mm  |     143 | Height of the ceramic body.                                                    |
| `base`    | 48–92 %    |      68 | Standing diameter relative to rim.                                             |
| `leaves`  | 4–28       |      16 | Number of leaves.                                                              |
| `blade`   | 72–285 mm  |     173 | Maximum leaf length.                                                           |
| `breadth` | 9–62 mm    |      34 | Leaf half width.                                                               |
| `droop`   | 0–96 %     |      54 | Tip droop relative to growth.                                                  |
| `flowers` | 0–7        |       4 | Independent flowering stems.                                                   |
| `stalk`   | 125–398 mm |     234 | Typical flower height above the soil.                                          |
| `spread`  | 39–189 mm  |      99 | Stalk spread.                                                                  |
| `petals`  | 4–10       |       7 | Petal count on each bloom.                                                     |
| `bloom`   | 17–52 mm   |      32 | Radius of the flower.                                                          |
| `phase`   | 0–359 deg  |      16 | Rotation of the growth pattern.                                                |
| `scale`   | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`   | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`    | sRGB8      | #B2603D | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`  | sRGB8      | #357044 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`    | sRGB8      | #E95561 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`  | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`    | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`  | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 70 surface parts under `object`, including `pot`, `soil`, `leaf.0`, `vein.0`, `leaf.1`, `vein.1`, `leaf.2`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              5376 |       141504 |           70 |
|   1 |              1856 |        57408 |           54 |
|   2 |               992 |        37632 |           54 |

## Native Models review

![Potted plant · Window geranium · native Babylon HD](context.jpg)

**Potted plant · Window geranium** · 5,376 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

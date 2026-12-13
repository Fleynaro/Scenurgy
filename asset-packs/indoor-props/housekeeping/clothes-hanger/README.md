# Clothes hanger

A curved wooden hanger with trouser bar, arm shaping and an open metal hook.

Gallery ID: `indoor-props/clothes-hanger`. [Builder](index.ts).

![Generated Clothes hanger in the first preset](preview.jpg)

## Editable examples

- **Oak suit hanger**: A curved wooden hanger with trouser bar, arm shaping and an open metal hook.
- **Coat rack**: Heavy stock without a lower bar.
- **Child wardrobe**: Shortened shoulders and slim crossbar.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range      | Default | Purpose                                                                        |
| :------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `span`   | 261–535 mm |     430 | Distance between arm ends.                                                     |
| `drop`   | 52–151 mm  |      92 | Fall from neck to shoulders.                                                   |
| `curve`  | 12–88 %    |      56 | Steepness of the shoulders.                                                    |
| `arm`    | 9–22 mm    |      15 | Stock radius.                                                                  |
| `tip`    | 53–100 %   |      77 | Shoulder tip thickness.                                                        |
| `hook`   | 18–43 mm   |      28 | Hook radius.                                                                   |
| `wire`   | 2–7 mm     |       4 | Hook rod radius.                                                               |
| `bar`    | 0–12 mm    |       7 | Optional trouser rail radius.                                                  |
| `neck`   | 14–49 mm   |      29 | Exposed hook stem.                                                             |
| `scale`  | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8      | #A2683A | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8      | #BBC5C1 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8      | #CD9958 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 5 surface parts under `object`, including `shoulder.-1`, `shoulder.1`, `crossbar`, `collar`, `hook`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1040 |        26400 |            5 |
|   1 |               416 |        12096 |            5 |
|   2 |               144 |         4896 |            5 |

## Native Models review

![Clothes hanger · Oak suit hanger · native Babylon HD](context.jpg)

**Clothes hanger · Oak suit hanger** · 1,040 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

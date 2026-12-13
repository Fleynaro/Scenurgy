# Rug

A woven floor rug with nested borders, raised diamond motifs, edge binding and terminal fringe.

Gallery ID: `indoor-props/rug`. [Builder](index.ts).

![Generated Rug in the first preset](preview.jpg)

## Editable examples

- **Caravan rug**: A woven floor rug with nested borders, raised diamond motifs, edge binding and terminal fringe.
- **Manor runner**: Long narrow body with one row of crests.
- **Wool bedside mat**: Short two-row mat and no fringe.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range       | Default | Purpose                                                                        |
| :------- | :---------- | ------: | :----------------------------------------------------------------------------- |
| `length` | 940–3210 mm |    2040 | Length without tassels.                                                        |
| `width`  | 660–2130 mm |    1370 | Width across the binding.                                                      |
| `pile`   | 7–31 mm     |      17 | Pile depth.                                                                    |
| `corner` | 6–76 mm     |      23 | Corner radius.                                                                 |
| `border` | 28–103 mm   |      64 | Width of the woven border.                                                     |
| `lines`  | 1–5         |       3 | Border line count.                                                             |
| `motifs` | 1–9         |       5 | Diamond columns across the rug.                                                |
| `rows`   | 1–6         |       3 | Number of rows along Z.                                                        |
| `fill`   | 44–91 %     |      79 | Motif size relative to pitch.                                                  |
| `fringe` | 0–167 mm    |      89 | Optional tassel length.                                                        |
| `tufts`  | 12–53       |      29 | Tassels per end.                                                               |
| `scale`  | 50–180 %    |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %    |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8       | #873E36 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8       | #D5AC69 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8       | #264352 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %     |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %     |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2         |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 101 surface parts under `object`, including `pile`, `long.-1.0`, `short.-1.0`, `long.-1.2`, `short.-1.2`, `long.1.0`, `short.1.0`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              3192 |       140688 |          101 |
|   1 |              2216 |        99696 |          101 |
|   2 |               284 |        16392 |           28 |

## Native Models review

![Rug · Caravan rug · native Babylon HD](context.jpg)

**Rug · Caravan rug** · 3,192 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

# Mop

A rope mop with draping twists of cotton and a socketed pole.

Gallery ID: `indoor-props/mop`. [Builder](index.ts).

![Generated Mop in the first preset](preview.jpg)

## Editable examples

- **Cotton deck mop**: A rope mop with draping twists of cotton and a socketed pole.
- **Sail loft**: Wide natural ropes and a longer staff.
- **Utility**: Short fine loops and a coloured cuff.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range       | Default | Purpose                                                                        |
| :------- | :---------- | ------: | :----------------------------------------------------------------------------- |
| `length` | 690–1550 mm |    1200 | Length above the head.                                                         |
| `shaft`  | 8–22 mm     |      13 | Radius of the pole.                                                            |
| `height` | 133–312 mm  |     211 | Free drop of the loops.                                                        |
| `spread` | 52–128 mm   |      94 | Outward reach of the tips.                                                     |
| `yarns`  | 9–29        |      19 | Number of rope loops.                                                          |
| `rope`   | 4–11 mm     |       7 | Rope radius.                                                                   |
| `twist`  | 0–151 deg   |      56 | Angular drift along each loop.                                                 |
| `socket` | 23–73 mm    |      49 | Socket radius.                                                                 |
| `grip`   | 48–241 mm   |     122 | Top grip length.                                                               |
| `scale`  | 50–180 %    |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %    |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8       | #E1D7BE | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8       | #3C777A | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8       | #D6AC69 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %     |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %     |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2         |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 23 surface parts under `object`, including `loop.0`, `loop.1`, `loop.2`, `loop.3`, `loop.4`, `loop.5`, `loop.6`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              9674 |       201564 |           23 |
|   1 |              3614 |        81732 |           23 |
|   2 |              1186 |        31164 |           23 |

## Native Models review

![Mop · Cotton deck mop · native Babylon HD](context.jpg)

**Mop · Cotton deck mop** · 9,674 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

# Draped curtain

Hanging fabric with adjustable pleats, tieback gather, contrasting hems and individual suspension loops.

Gallery ID: `indoor-props/curtain`. [Builder](index.ts).

![Generated Draped curtain in the first preset](preview.jpg)

## Editable examples

- **Drawing room**: Hanging fabric with adjustable pleats, tieback gather, contrasting hems and individual suspension loops.
- **Flat linen**: Quiet folds with no tieback.
- **Stage drape**: Deep folds drawn strongly to one side.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range       | Default | Purpose                                                                        |
| :------- | :---------- | ------: | :----------------------------------------------------------------------------- |
| `width`  | 531–2611 mm |    1430 | Width along top.                                                               |
| `drop`   | 822–3340 mm |    2160 | Length from header to floor.                                                   |
| `folds`  | 4–17        |      10 | Pleats across the fabric.                                                      |
| `wave`   | 14–118 mm   |      64 | Pleat amplitude.                                                               |
| `gather` | 0–78 %      |      39 | Local narrowing at tie.                                                        |
| `pull`   | 0–56 %      |      17 | Sideways draw at tie.                                                          |
| `height` | 25–74 %     |      46 | Tie location from bottom.                                                      |
| `hem`    | 28–127 mm   |      73 | Width of lower border.                                                         |
| `loops`  | 4–16        |       9 | Suspension rings.                                                              |
| `rod`    | 9–29 mm     |      19 | Curtain rod radius.                                                            |
| `tie`    | 0–86 mm     |      51 | Optional sash width.                                                           |
| `scale`  | 50–180 %    |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %    |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8       | #27566B | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8       | #B49459 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8       | #D9B077 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %     |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %     |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2         |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 22 surface parts under `object`, including `cloth`, `hem`, `tab.0`, `tab.1`, `tab.2`, `tab.3`, `tab.4`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |             10288 |       215424 |           22 |
|   1 |              3808 |        87216 |           22 |
|   2 |              1424 |        35568 |           22 |

## Native Models review

![Draped curtain · Drawing room · native Babylon HD](context.jpg)

**Draped curtain · Drawing room** · 10,288 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

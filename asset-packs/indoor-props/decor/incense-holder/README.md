# Incense holder

A ceramic ash boat with a rising tip, rolled sides, stick socket and inlaid dots.

Gallery ID: `indoor-props/incense-holder`. [Builder](index.ts).

![Generated Incense holder in the first preset](preview.jpg)

## Editable examples

- **Sandalwood boat**: A ceramic ash boat with a rising tip, rolled sides, stick socket and inlaid dots.
- **Porcelain tray**: Broad empty rest with a deep scoop.
- **Altar rest**: A long slim tray with close gilt inlay.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range      | Default | Purpose                                                                        |
| :------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length` | 175–377 mm |     281 | Boat length.                                                                   |
| `width`  | 39–94 mm   |      52 | Outside width.                                                                 |
| `rise`   | 8–46 mm    |      21 | Upturn at ends.                                                                |
| `scoop`  | 3–15 mm    |       8 | Channel depth.                                                                 |
| `rim`    | 1–5 mm     |       3 | Edge piping radius.                                                            |
| `stick`  | 0–287 mm   |     216 | Optional incense stick length.                                                 |
| `angle`  | 17–69 deg  |      31 | Inclination above horizontal.                                                  |
| `socket` | 7–16 mm    |      12 | Radius of the seat.                                                            |
| `dots`   | 0–16       |       8 | Inlaid dot count.                                                              |
| `scale`  | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8      | #2D5D69 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8      | #8D4C34 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8      | #E5B657 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 15 surface parts under `object`, including `boat`, `foot`, `lip.-1`, `lip.1`, `socket`, `dot.0`, `dot.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              3952 |        86928 |           15 |
|   1 |              1360 |        34320 |           15 |
|   2 |               272 |         7920 |            7 |

## Native Models review

![Incense holder · Sandalwood boat · native Babylon HD](context.jpg)

**Incense holder · Sandalwood boat** · 3,952 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

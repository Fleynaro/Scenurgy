# Wineglass

A transparent curved bowl and flared foot on a slim glass stem.

Gallery ID: `indoor-props/wineglass`. [Builder](index.ts).

![Generated Wineglass in the first preset](preview.jpg)

## Editable examples

- **Etched glass**: A transparent curved bowl and flared foot on a slim glass stem.
- **Flute**: Tall narrow glass with undressed stem.
- **Festive goblet**: Wide tinted goblet with a large bead.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range     | Default | Purpose                                                                        |
| :------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius` | 28–63 mm  |      41 | Maximum bowl radius.                                                           |
| `bowl`   | 60–141 mm |      93 | Bowl height.                                                                   |
| `stem`   | 42–139 mm |      83 | Stem length.                                                                   |
| `neck`   | 58–100 %  |      79 | Mouth diameter relative to bowl.                                               |
| `bulge`  | 31–68 %   |      49 | Height of the widest point.                                                    |
| `wall`   | 1–4 mm    |       2 | Lip thickness.                                                                 |
| `foot`   | 24–58 mm  |      38 | Radius of spread foot.                                                         |
| `shaft`  | 3–8 mm    |       4 | Stem radius.                                                                   |
| `bead`   | 0–14 mm   |       8 | Coloured foot bead radius.                                                     |
| `rim`    | 0–3 mm    |       1 | Gilded edging radius.                                                          |
| `scale`  | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8     | #9DC8CC | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8     | #658E94 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8     | #D4AD64 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 5 surface parts under `object`, including `foot`, `stem`, `bowl`, `knot`, `rim`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              4000 |        81792 |            5 |
|   1 |              1168 |        25968 |            5 |
|   2 |               360 |         8976 |            5 |

## Native Models review

![Wineglass · Etched glass · native Babylon HD](context.jpg)

**Wineglass · Etched glass** · 4,000 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

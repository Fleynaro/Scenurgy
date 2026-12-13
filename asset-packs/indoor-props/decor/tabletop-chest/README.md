# Tabletop chest

A small keepsake box with arched lid, separately bound straps, front clasp and mounted corner studs.

Gallery ID: `indoor-props/tabletop-chest`. [Builder](index.ts).

![Generated Tabletop chest in the first preset](preview.jpg)

## Editable examples

- **Carved casket**: A small keepsake box with arched lid, separately bound straps, front clasp and mounted corner studs.
- **Travel box**: Shallow dome, close straps and no feet.
- **Jewellery chest**: Fine arched lid set on brass feet.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range      | Default | Purpose                                                                        |
| :------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length` | 134–368 mm |     251 | Width across front.                                                            |
| `span`   | 92–232 mm  |     144 | Front to back depth.                                                           |
| `height` | 67–192 mm  |     104 | Height to the lid seam.                                                        |
| `crown`  | 13–92 mm   |      43 | Rise of the domed lid.                                                         |
| `straps` | 0–4        |       2 | Binding straps over lid.                                                       |
| `band`   | 7–23 mm    |      14 | Strap width.                                                                   |
| `foot`   | 0–25 mm    |      11 | Height of feet.                                                                |
| `clasp`  | 17–59 mm   |      37 | Width of plated clasp.                                                         |
| `pins`   | 0–6        |       4 | Decorative studs on each side of clasp.                                        |
| `scale`  | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8      | #844D2D | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8      | #473025 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8      | #C29852 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 25 surface parts under `object`, including `foot.-1.-1`, `foot.-1.1`, `foot.1.-1`, `foot.1.1`, `strap.0`, `binding.0.-1`, `binding.0.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              2576 |        84384 |           25 |
|   1 |              1176 |        41328 |           25 |
|   2 |               432 |        18048 |           17 |

## Native Models review

![Tabletop chest · Carved casket · native Babylon HD](context.jpg)

**Tabletop chest · Carved casket** · 2,576 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

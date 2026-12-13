# Spoon

A table spoon with a concave oval bowl and a raised, studded handle.

Gallery ID: `indoor-props/spoon`. [Builder](index.ts).

![Generated Spoon in the first preset](preview.jpg)

## Editable examples

- **Walnut soup spoon**: A table spoon with a concave oval bowl and a raised, studded handle.
- **Teaspoon**: Small head with a narrow ebony handle.
- **Serving spoon**: Deep scoop on a long raised grip.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key      | Range     | Default | Purpose                                                                        |
| :------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `length` | 43–88 mm  |      67 | Scoop length.                                                                  |
| `width`  | 27–57 mm  |      42 | Scoop width.                                                                   |
| `dip`    | 6–17 mm   |      11 | Bowl depth.                                                                    |
| `shank`  | 74–157 mm |     112 | Handle reach.                                                                  |
| `grip`   | 11–28 mm  |      17 | Sleeve width.                                                                  |
| `rise`   | 0–22 mm   |       8 | Grip rise.                                                                     |
| `throat` | 23–55 %   |      37 | Portion of shank left bare.                                                    |
| `studs`  | 0–6       |       3 | Inset stud count.                                                              |
| `scale`  | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`  | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`   | sRGB8     | #C6CACD | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent` | sRGB8     | #6A4531 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`   | sRGB8     | #D0A157 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish` | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`   | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail` | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 6 surface parts under `object`, including `bowl`, `neck`, `grip`, `stud.0`, `stud.1`, `stud.2`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1648 |        36000 |            6 |
|   1 |               512 |        14016 |            6 |
|   2 |               104 |         3408 |            3 |

## Native Models review

![Spoon · Walnut soup spoon · native Babylon HD](context.jpg)

**Spoon · Walnut soup spoon** · 1,648 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

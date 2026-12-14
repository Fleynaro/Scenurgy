# Bowl

An open bowl with a shaped ceramic wall, raised foot and underglaze bands.

Gallery ID: `indoor-props/bowl`. [Builder](index.ts).

![Generated Bowl in the first preset](preview.jpg)

## Editable examples

- **Sea glaze**: An open bowl with a shaped ceramic wall, raised foot and underglaze bands.
- **Deep rice bowl**: Tight foot and steep sides.
- **Carved basin**: Wide foot and heavy rolled rim.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range     | Default | Purpose                                                                        |
| :---------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius`    | 55–153 mm |      86 | Mouth radius.                                                                  |
| `height`    | 43–121 mm |      67 | Height to the lip.                                                             |
| `heel`      | 27–67 %   |      42 | Foot diameter relative to mouth.                                               |
| `roundness` | 8–87 %    |      38 | Bow of the profile.                                                            |
| `wall`      | 3–7 mm    |       5 | Approximate shell thickness.                                                   |
| `stand`     | 3–13 mm   |       7 | Height of the foot ring.                                                       |
| `lip`       | 1–5 mm    |       3 | Rolled lip radius.                                                             |
| `bands`     | 0–6       |       3 | Stripes under the lip.                                                         |
| `spacing`   | 3–9 %     |       6 | Stripe spacing relative to height.                                             |
| `scale`     | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8     | #24676D | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8     | #D2AD61 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8     | #ECE0BE | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 6 surface parts under `object`, including `foot`, `stripe.1`, `ceramic`, `lip`, `stripe.0`, `stripe.2`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              3392 |        67200 |            6 |
|   1 |              1184 |        24192 |            6 |
|   2 |               208 |         4992 |            3 |

## Native Models review

![Bowl · Sea glaze · native Babylon HD](context.jpg)

**Bowl · Sea glaze** · 3,392 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

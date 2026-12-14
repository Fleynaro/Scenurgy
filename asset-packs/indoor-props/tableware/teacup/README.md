# Teacup

A flared porcelain cup on a pedestal with a recurved ear and painted bands.

Gallery ID: `indoor-props/teacup`. [Builder](index.ts).

![Generated Teacup in the first preset](preview.jpg)

## Editable examples

- **Chinoiserie blue**: A flared porcelain cup on a pedestal with a recurved ear and painted bands.
- **Fluted café**: Tall, narrow vessel and a deep handle.
- **Afternoon tea**: Wide fine china and three gold lines.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key       | Range     | Default | Purpose                                                                        |
| :-------- | :-------- | ------: | :----------------------------------------------------------------------------- |
| `radius`  | 32–74 mm  |      51 | Rim radius.                                                                    |
| `height`  | 51–115 mm |      69 | Overall height.                                                                |
| `foot`    | 4–16 mm   |       8 | Raised foot height.                                                            |
| `flare`   | 10–52 %   |      34 | Lower narrowing relative to rim.                                               |
| `wall`    | 2–5 mm    |       3 | Porcelain gauge.                                                               |
| `reach`   | 21–54 mm  |      31 | Projection of the ear.                                                         |
| `handle`  | 3–8 mm    |       4 | Ear radius.                                                                    |
| `span`    | 42–77 %   |      58 | Vertical spread of the ear.                                                    |
| `stripes` | 0–4       |       2 | Painted lines under the rim.                                                   |
| `scale`   | 50–180 %  |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`   | 65–140 %  |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`    | sRGB8     | #ECE3C7 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`  | sRGB8     | #445C8B | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`    | sRGB8     | #D39845 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`  | 0–100 %   |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`    | 0–100 %   |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`  | 0–2       |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 6 surface parts under `object`, including `foot`, `border.0`, `border.1`, `bowl`, `ear`, `lip`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              3224 |        67440 |            6 |
|   1 |              1104 |        24912 |            6 |
|   2 |               360 |         9072 |            6 |

## Native Models review

![Teacup · Chinoiserie blue · native Babylon HD](context.jpg)

**Teacup · Chinoiserie blue** · 3,224 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

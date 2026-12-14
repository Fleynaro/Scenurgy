# Box grater

A tapered four-face grater with a standing rim, continuous handle and banks of raised teeth.

Gallery ID: `indoor-props/grater`. [Builder](index.ts).

![Generated Box grater in the first preset](preview.jpg)

## Editable examples

- **Box grater**: A tapered four-face grater with a standing rim, continuous handle and banks of raised teeth.
- **Fine shredder**: Tall slim body with close small teeth.
- **Market grater**: Wide shallow body with sparse large teeth.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key       | Range      | Default | Purpose                                                                        |
| :-------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `width`   | 83–176 mm  |     114 | Width at the standing rim.                                                     |
| `span`    | 56–123 mm  |      84 | Base depth along Z.                                                            |
| `height`  | 114–234 mm |     175 | Working face height.                                                           |
| `taper`   | 8–39 %     |      24 | Width and depth lost toward the top.                                           |
| `rows`    | 4–11       |       8 | Rows of raised teeth per broad face.                                           |
| `columns` | 3–8        |       6 | Teeth per row.                                                                 |
| `pitch`   | 30–84 %    |      61 | Tooth opening relative to available pitch.                                     |
| `handle`  | 24–72 mm   |      39 | Carry loop clearance.                                                          |
| `grip`    | 5–11 mm    |       8 | Radius of the coated loop.                                                     |
| `foot`    | 6–18 mm    |      11 | Rubber skirt height.                                                           |
| `scale`   | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`   | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`    | sRGB8      | #B4BDC4 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`  | sRGB8      | #31463C | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`    | sRGB8      | #D8B16C | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`  | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`    | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`  | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 199 surface parts under `object`, including `boot`, `carry`, `cap`, `broad.-1`, `narrow.-1`, `tooth.-1.0.0`, `tooth.-1.0.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              4456 |       178704 |          199 |
|   1 |              2944 |       134976 |          199 |
|   2 |               120 |         4656 |            7 |

## Native Models review

![Box grater · native Babylon HD](context.jpg)

**Box grater** · 4,456 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

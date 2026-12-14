# Toothpaste tube

A capped squeeze tube that flattens continuously toward its sealed tail.

Gallery ID: `indoor-props/toothpaste-tube`. [Builder](index.ts).

![Generated Toothpaste tube in the first preset](preview.jpg)

## Editable examples

- **Striped tube**: A capped squeeze tube that flattens continuously toward its sealed tail.
- **Travel tube**: Short body and a substantial seam.
- **Family tube**: Wide body with a tall cap and broad print.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key       | Range      | Default | Purpose                                                                        |
| :-------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius`  | 15–31 mm   |      23 | Round shoulder radius.                                                         |
| `height`  | 103–212 mm |     157 | Body length.                                                                   |
| `cap`     | 14–39 mm   |      26 | Standing cap height.                                                           |
| `neck`    | 42–84 %    |      62 | Cap diameter relative to body.                                                 |
| `flatten` | 31–94 %    |      64 | Rate of flattening.                                                            |
| `seam`    | 4–13 mm    |       8 | Sealed edge height.                                                            |
| `label`   | 16–57 %    |      34 | Fraction of body covered by label.                                             |
| `bands`   | 0–4        |       2 | Stripes below label.                                                           |
| `ribs`    | 0–21       |      12 | Cap grip ridges.                                                               |
| `scale`   | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`   | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`    | sRGB8      | #E9E6D6 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`  | sRGB8      | #286371 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`    | sRGB8      | #D7543B | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`  | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`    | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`  | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 19 surface parts under `object`, including `cap`, `label`, `knurl.0`, `knurl.1`, `knurl.2`, `knurl.3`, `knurl.4`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              4256 |       105696 |           19 |
|   1 |              1456 |        43200 |           19 |
|   2 |               352 |        10560 |            7 |

## Native Models review

![Toothpaste tube · Striped tube · native Babylon HD](context.jpg)

**Toothpaste tube · Striped tube** · 4,256 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

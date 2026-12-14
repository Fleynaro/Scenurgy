# Cutting board

Laminated hardwood board with alternating end strips and a projecting hanging tab.

Gallery ID: `indoor-props/cutting-board`. [Builder](index.ts).

![Generated Cutting board in the first preset](preview.jpg)

## Editable examples

- **Maple and walnut**: Laminated hardwood board with alternating end strips and a projecting hanging tab.
- **Butcher block**: Thick square block with close laminate strips and no handle.
- **Bread paddle**: Narrow board with a long projecting grip.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range      | Default | Purpose                                                                        |
| :---------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length`    | 230–590 mm |     380 | Overall length before adding the tab.                                          |
| `width`     | 153–373 mm |     238 | Width of the working face.                                                     |
| `thickness` | 12–55 mm   |      24 | Board stock thickness.                                                         |
| `radius`    | 5–54 mm    |      23 | Corner rounding radius.                                                        |
| `tab`       | 0–123 mm   |      64 | Handle extension; zero omits the handle and ring.                              |
| `tabWidth`  | 38–95 mm   |      61 | Handle shoulder width.                                                         |
| `strips`    | 2–12       |       6 | Number of graduated face laminations.                                          |
| `inlay`     | 1–9 mm     |       4 | Width of contrasting end stripes.                                              |
| `loop`      | 6–23 mm    |      12 | Radius of the hanging ring.                                                    |
| `scale`     | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8      | #B27843 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8      | #69381D | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8      | #E7BC7C | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 11 surface parts under `object`, including `board`, `handle`, `laminate.0`, `laminate.2`, `laminate.4`, `end-strip.-1`, `end-strip.1`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1472 |        49728 |           11 |
|   1 |               672 |        23760 |           11 |
|   2 |               192 |         6624 |            5 |

## Native Models review

![Cutting board · Maple and walnut · native Babylon HD](context.jpg)

**Cutting board · Maple and walnut** · 1,472 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

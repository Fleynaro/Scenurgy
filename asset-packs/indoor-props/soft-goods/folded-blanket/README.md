# Folded blanket

A thick folded blanket with alternating rolled folds, inset layers and woven border stripes.

Gallery ID: `indoor-props/folded-blanket`. [Builder](index.ts).

![Generated Folded blanket in the first preset](preview.jpg)

## Editable examples

- **Cedar quilt**: A thick folded blanket with alternating rolled folds, inset layers and woven border stripes.
- **Guest linen**: Two thin folds and a restrained border.
- **Winter throw**: Large high loft stack with strong edge contrast.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range      | Default | Purpose                                                                        |
| :---------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `length`    | 317–988 mm |     673 | Folded length.                                                                 |
| `width`     | 191–651 mm |     468 | Folded width.                                                                  |
| `layers`    | 2–7        |       4 | Visible overlapping layers.                                                    |
| `loft`      | 13–57 mm   |      29 | Thickness per layer.                                                           |
| `offset`    | 0–29 mm    |      11 | Offset of the fold on successive layers.                                       |
| `rounding`  | 13–71 mm   |      39 | Corner radius.                                                                 |
| `stripes`   | 0–6        |       3 | Top border stripe count.                                                       |
| `spacing`   | 9–28 mm    |      19 | Separation of stripe centres.                                                  |
| `trimWidth` | 4–12 mm    |       9 | Width of inset strands.                                                        |
| `scale`     | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8      | #B08069 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8      | #EFE0B6 | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8      | #54443C | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 13 surface parts under `object`, including `fold.0`, `fold.2`, `return.0`, `fold.1`, `return.1`, `return.2`, `fold.3`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              1344 |        56448 |           13 |
|   1 |               672 |        28224 |           13 |
|   2 |               416 |        17472 |           13 |

## Native Models review

![Folded blanket · Cedar quilt · native Babylon HD](context.jpg)

**Folded blanket · Cedar quilt** · 1,344 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

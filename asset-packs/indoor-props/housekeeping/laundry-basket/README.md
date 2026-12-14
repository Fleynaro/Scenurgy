# Laundry basket

A woven open basket with upright reeds, crossing bands and twin ear loops.

Gallery ID: `indoor-props/laundry-basket`. [Builder](index.ts).

![Generated Laundry basket in the first preset](preview.jpg)

## Editable examples

- **Wicker hamper**: A woven open basket with upright reeds, crossing bands and twin ear loops.
- **Market trug**: Broad low basket with open weave.
- **Linen hamper**: Tall rounded profile with a tight weave.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key        | Range      | Default | Purpose                                                                        |
| :--------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius`   | 175–388 mm |     277 | Long radius at the opening.                                                    |
| `oval`     | 54–97 %    |      71 | Short axis share.                                                              |
| `base`     | 61–93 %    |      77 | Standing width relative to lip.                                                |
| `height`   | 183–471 mm |     314 | Height to the rolled edge.                                                     |
| `uprights` | 12–38      |      24 | Upright reed count.                                                            |
| `courses`  | 5–16       |      11 | Wicker row count.                                                              |
| `coverage` | 42–88 %    |      67 | Row width as a fraction of pitch.                                              |
| `gauge`    | 4–11 mm    |       7 | Upright radius.                                                                |
| `loop`     | 29–83 mm   |      57 | Handle rise.                                                                   |
| `scale`    | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`    | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`     | sRGB8      | #B58550 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`   | sRGB8      | #6A442B | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`     | sRGB8      | #E4BD7A | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`   | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`     | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`   | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 39 surface parts under `object`, including `bottom`, `weft.1`, `weft.2`, `weft.4`, `weft.5`, `weft.7`, `weft.8`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |              4336 |       128448 |           39 |
|   1 |              1632 |        51312 |           39 |
|   2 |               912 |        32544 |           39 |

## Native Models review

![Laundry basket · Wicker hamper · native Babylon HD](context.jpg)

**Laundry basket · Wicker hamper** · 4,336 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

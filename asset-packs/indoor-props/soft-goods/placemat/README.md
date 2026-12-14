# Woven placemat

An oval tabletop mat made of concentric braided coils with a contrasting border and radial ties.

Gallery ID: `indoor-props/placemat`. [Builder](index.ts).

![Generated Woven placemat in the first preset](preview.jpg)

## Editable examples

- **Honey rattan**: An oval tabletop mat made of concentric braided coils with a contrasting border and radial ties.
- **Round reed mat**: Full circular field with broad coils and no ties.
- **Linen setting**: Elongated fine weave and closely spaced bindings.

## Controls

Each row is editable after applying any example. Distances are millimetres before scaling. Positive Y points up. The close, medium and far representations use the same local part keys for retained geometry.

| Key         | Range      | Default | Purpose                                                                        |
| :---------- | :--------- | ------: | :----------------------------------------------------------------------------- |
| `radius`    | 134–291 mm |     216 | Long radius of the mat.                                                        |
| `oval`      | 55–100 %   |      73 | Short axis length relative to long axis.                                       |
| `thickness` | 4–13 mm    |       6 | Thickness below the braid.                                                     |
| `coils`     | 6–22       |      14 | Individual raised coils.                                                       |
| `braid`     | 39–98 %    |      81 | Fill of each radial pitch.                                                     |
| `bands`     | 1–6        |       3 | Every nth row uses a contrasting colour.                                       |
| `ties`      | 0–23       |      12 | Number of rim bindings.                                                        |
| `tieWidth`  | 1–6 mm     |       3 | Radius of each tie.                                                            |
| `rim`       | 2–11 mm    |       6 | Heavy outer binding radius.                                                    |
| `scale`     | 50–180 %   |     100 | Uniform size relative to the dimensions below.                                 |
| `depth`     | 65–140 %   |     100 | Additional stretch along local Z; also affects fittings and inlays.            |
| `body`      | sRGB8      | #B88747 | Packed sRGB8 for the main material; independent of the physical substrate.     |
| `accent`    | sRGB8      | #77502A | Packed sRGB8 for secondary parts; independent of the physical substrate.       |
| `trim`      | sRGB8      | #E2C285 | Packed sRGB8 for edge and detail parts; independent of the physical substrate. |
| `polish`    | 0–100 %    |      50 | Reduce microsurface roughness without changing the substrate.                  |
| `wear`      | 0–100 %    |       4 | Add weathering and increase microsurface roughness.                            |
| `detail`    | 0–2        |       0 | 0 close, 1 medium, 2 far. Changes actual tessellation.                         |

Screenshot: the actual close-level geometry and material factors rendered offline with Babylon.js in headless Chromium. Studio lighting is not baked into the object.

## Geometry and measurement

The first preset resolves 28 surface parts under `object`, including `foundation`, `coil.1`, `coil.2`, `coil.4`, `coil.5`, `coil.7`, `coil.8`. The same address is used for the construction slot and the geometry range. See [construction, algorithms and local reproduction](../../home/README.md).

| LOD | Indexed triangles | Buffer bytes | Retained IDs |
| --: | ----------------: | -----------: | -----------: |
|   0 |             10496 |       197472 |           28 |
|   1 |              3904 |        75408 |           28 |
|   2 |               704 |        15312 |           19 |

## Native Models review

![Woven placemat · Honey rattan · native Babylon HD](context.jpg)

**Woven placemat · Honey rattan** · 10,496 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

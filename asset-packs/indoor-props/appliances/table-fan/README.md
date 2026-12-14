# Table fan

Desk circulator with a separate guard cage, pitched radial paddles, hub and switch base.

![Table fan, direct near-level geometry](preview.jpg)

The CPU studio render above uses **Desktop breeze**, not a concept illustration. Open `/models.html?model=indoor-props/table-fan` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

- **Desktop breeze**: Five dark paddles behind an open wire guard.
- **Workshop fan**: Large black grille, broad stand and dense spokes.
- **Bedside air**: Small fan with a low stem and two speed keys.

## Retained Gallery inspection

**Interact**: manual blade index. Only installed, visible
stock can move. Restore the initial position without rebuilding the model.
This is a mechanical inspection, not electronic, fluid or acoustic simulation.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key        | Range        | Step |   Default | Meaning                                                                              |
| ---------- | ------------ | ---: | --------: | ------------------------------------------------------------------------------------ |
| `radius`   | 72 … 240 mm  |    1 |       154 | Outer grille radius.                                                                 |
| `lift`     | 22 … 194 mm  |    1 |        92 | Clearance below the grille.                                                          |
| `paddles`  | 3 … 8        |    1 |         5 | Number of fan paddles.                                                               |
| `rings`    | 1 … 7        |    1 |         4 | Intermediate circular guard hoops.                                                   |
| `spokes`   | 6 … 32       |    1 |        18 | Front grille wires.                                                                  |
| `hub`      | 0.15 … 0.38  | 0.01 |      0.23 | Central hub radius relative to guard radius.                                         |
| `foot`     | 0.6 … 1.55   | 0.01 |      1.27 | Foot width relative to guard radius.                                                 |
| `keys`     | 1 … 6        |    1 |         4 | Switch count on the stand.                                                           |
| `size`     | 0.5 … 2 ×    | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`    | 0 … 16777215 |    1 | `#315566` | Main coating, packed sRGB8.                                                          |
| `trim`     | 0 … 16777215 |    1 | `#e8b56a` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic` | 0 … 1        | 0.01 |      0.18 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`   | 0 … 1        | 0.01 |      0.65 | Polish main coating and trim from satin to glossy.                                   |
| `wear`     | 0 … 1        | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`      | 0 … 2        |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 317.9 × 404.9 × 177.1 mm. Pick families: `stand`, `motor`, `rotor`, `guard`, `switches`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      6668 |       146856 |     4 |            36 |
| 1   |      2516 |        59256 |     4 |            36 |
| 2   |       448 |        13152 |     3 |            19 |

## Native Models review

![Table fan · Desktop breeze · native Babylon HD](context.jpg)

**Table fan · Desktop breeze** · 6,668 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

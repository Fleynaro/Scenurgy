# Jedi Temple · Gilded arcade

## HD inspection

![Gilded crossbeams and sconces leading to the diamond door](../../hd/jedi-temple-gilded-arcade.jpg)

**Jedi Temple · Gilded arcade** · LOD 0 · 6,666 triangles · 9 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Corridor kit, algorithms and seams](../README.md) · [Builder](index.ts) · [Reference folder](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple/corridor-3)

The entrance turns west through the first bay. The opposite end is dressed with a shut pair of leaves. The triangular capital supports, dark fluted shafts and deep yellow roof ribs are separately adjustable; the Silver forum preset opens all four ways.

Models ID: `jedi-temple-gilded-arcade`. Dimensions are estimated from the reference. The first example sets the default. Read the sheets left to right, then top to bottom.

![Gilded arcade preset renders](presets.jpg)

- **Gold return**: Side outlet, ribbed ceiling, amber sconces, enclosed far door.
- **Silver forum**: Four unsealed portals below a cool stone ceiling.
- **Lamp cloister**: An open colonnade beside pale glass.
- **Climbing arcade**: A split-level survey of a beamed walk.

## Visual inspection and cost

Reverse and detail views of the default at LOD0, then the default camera at LOD1 and LOD2.

![Reverse, detail, medium and far renders](inspection.jpg)

| LOD | Triangles | Render bytes | Draws | Parts | Slots | Contact faces |
| --- | --------- | ------------ | ----- | ----- | ----- | ------------- |
| 0   | 6666      | 751036       | 9     | 437   | 409   | 672           |
| 1   | 3446      | 308964       | 9     | 304   | 276   | 672           |
| 2   | 1524      | 85896        | 9     | 200   | 172   | 672           |

[Capture setup and local tests](../README.md#reproduce). XYZ positions in local metres.

| View            | Eye                  | Target                | FOV  |
| --------------- | -------------------- | --------------------- | ---- |
| Gold return     | `[1.59, 1.68, 1.05]` | `[-1.06, 2.08, 11.9]` | 1.07 |
| Silver forum    | `[2, 1.8, 0.75]`     | `[-1.5, 2, 5]`        | 1.09 |
| Lamp cloister   | `[1, 1.5, 1]`        | `[-0.6, 2.5, 9]`      | 1.09 |
| Climbing arcade | `[10, 8, 13]`        | `[0, 0.5, 8]`         | 1.09 |
| Reverse         | `[1.25, 1.86, 16]`   | `[-0.88, 2, 6]`       | 1.09 |
| Detail          | `[-0.22, 1.86, 3.0]` | `[2.2, 2.38, 5.3]`    | 1.09 |

## Controls

Sparse edits override the values below. Fractions use 0–1, colour integers use packed sRGB. Zero removes optional motifs, windows and steps. See [the shared schema](../controls.ts) and [kit constraints](../README.md#interface-and-seams).

| Key            | Meaning                              | Allowed (step)   | Default   |
| -------------- | ------------------------------------ | ---------------- | --------- |
| `width`        | Interior width (m)                   | 4.6–13 (0.1)     | `5.6`     |
| `height`       | Floor to vault (m)                   | 3.8–11 (0.1)     | `4.8`     |
| `bays`         | Level landings                       | 2–9 (1)          | `5`       |
| `pitch`        | Landing length (m)                   | 3.8–6.5 (0.1)    | `3.8`     |
| `steps`        | Risers per flight                    | 0–18 (1)         | `0`       |
| `riser`        | Step rise (m)                        | 0.1–0.19 (0.005) | `0.15`    |
| `tread`        | Step run (m)                         | 0.26–0.48 (0.01) | `0.32`    |
| `rail`         | Stair parapet (m)                    | 0–0.95 (0.05)    | `0`       |
| `window`       | Glazed fraction of bay               | 0–0.68 (0.01)    | `0`       |
| `glassOpacity` | Glazing opacity                      | 0.08–0.95 (0.01) | `0.52`    |
| `spring`       | Arch rounding                        | 0.15–1 (0.05)    | `0.95`    |
| `pillar`       | Shaft radius (m)                     | 0.16–0.36 (0.01) | `0.22`    |
| `flutes`       | Vertical flutes                      | 0–14 (1)         | `9`       |
| `crown`        | Knee brace reach                     | 0–1 (0.05)       | `1`       |
| `pedestal`     | Plinth height (m)                    | 0.35–1.6 (0.05)  | `0.85`    |
| `reveal`       | Round-headed pier niche              | 0–1 (0.05)       | `0`       |
| `girths`       | Wall friezes                         | 0–5 (1)          | `0`       |
| `plaque`       | Relief medallion diameter (m)        | 0–1 (0.05)       | `0`       |
| `ribs`         | Ceiling slats per bay                | 0–14 (1)         | `10`      |
| `stars`        | Coffer rosettes across               | 0–12 (1)         | `0`       |
| `carpet`       | Carpet width fraction                | 0–0.88 (0.01)    | `0`       |
| `band`         | Inlaid carpet motif                  | 0–1 (0.05)       | `0`       |
| `roundel`      | Border rosette diameter              | 0–1 (0.05)       | `0`       |
| `lampHeight`   | Light centre (m)                     | 1.45–2.5 (0.05)  | `1.85`    |
| `lampSize`     | Bowl radius (m)                      | 0.08–0.23 (0.01) | `0.14`    |
| `tube`         | Luminous cylinder (m)                | 0.12–0.85 (0.01) | `0.73`    |
| `gain`         | Emitter gain                         | 0–3 (0.05)       | `1.1`     |
| `wash`         | Legacy field, hidden and ignored     | 0–1 (0.01)       | `0`       |
| `wall`         | Wall                                 | 000000–FFFFFF    | `#97835B` |
| `shaft`        | Shaft                                | 000000–FFFFFF    | `#574B42` |
| `rim`          | Dressed trim                         | 000000–FFFFFF    | `#D4B474` |
| `metal`        | Bronze                               | 000000–FFFFFF    | `#B69351` |
| `paving`       | Floor                                | 000000–FFFFFF    | `#5D5B5E` |
| `rug`          | Carpet                               | 000000–FFFFFF    | `#8D5C45` |
| `ceiling`      | Soffit                               | 000000–FFFFFF    | `#D7AC59` |
| `glass`        | Glass                                | 000000–FFFFFF    | `#355776` |
| `light`        | Diffuser                             | 000000–FFFFFF    | `#FFE698` |
| `polish`       | Stone polish                         | 0–1 (0.01)       | `0.47`    |
| `grain`        | Mineral grain                        | 0–1 (0.01)       | `0.42`    |
| `seed`         | Grain seed                           | 0–65535 (1)      | `177`     |
| `lod`          | Detail level                         | 0–2 (1)          | `0`       |
| `repeated`     | Stairs between all bays              | Boolean          | `false`   |
| `carpetStairs` | Carry carpet up steps                | Boolean          | `true`    |
| `left`         | First bay: −X outlet                 | Boolean          | `true`    |
| `right`        | First bay: +X outlet                 | Boolean          | `false`   |
| `sideDoor`     | Recessed side door                   | Boolean          | `false`   |
| `endDoor`      | Close far outlet                     | Boolean          | `true`    |
| `blindEnd`     | Solid dressed end wall               | Boolean          | `false`   |
| `paired`       | Two lamps per panel                  | Boolean          | `false`   |
| `cutaway`      | Remove roof and east wall in preview | Boolean          | `false`   |

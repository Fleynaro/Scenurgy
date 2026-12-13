# Jedi Temple · Processional stair

## HD inspection

![Blue runner rising between stone piers and warm wall lamps](../../hd/jedi-temple-processional-stair.jpg)

**Jedi Temple · Processional stair** · LOD 0 · 8,272 triangles · 11 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Corridor kit, algorithms and seams](../README.md) · [Builder](index.ts) · [Reference folder](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple/corridor-2)

Three flights of six steps climb 2.70 m under dressed beams. The blue inlay follows both the treads and the vertical riser faces. Change the number of horizontal landings without losing the intermediate floors.

Models ID: `jedi-temple-processional-stair`. Dimensions are estimated from the reference. The first example sets the default. Read the sheets left to right, then top to bottom.

![Processional stair preset renders](presets.jpg)

- **Blue processional**: Three six-riser flights, bronze plaques and dark limestone.
- **Lower reading stair**: Single narrow red flight with high windows.
- **Sunlit crossing**: A short landing with bronze slats and east outlet.
- **Staggered survey**: A roof-off side view with wider landings.

## Visual inspection and cost

Reverse and detail views of the default at LOD0, then the default camera at LOD1 and LOD2.

![Reverse, detail, medium and far renders](inspection.jpg)

| LOD | Triangles | Render bytes | Draws | Parts | Slots | Contact faces |
| --- | --------- | ------------ | ----- | ----- | ----- | ------------- |
| 0   | 8272      | 878048       | 11    | 694   | 660   | 1010          |
| 1   | 3922      | 350572       | 10    | 419   | 385   | 1010          |
| 2   | 2114      | 120684       | 10    | 315   | 289   | 1010          |

[Capture setup and local tests](../README.md#reproduce). XYZ positions in local metres.

| View                | Eye                  | Target                 | FOV  |
| ------------------- | -------------------- | ---------------------- | ---- |
| Blue processional   | `[1.16, 1.57, 1.11]` | `[-0.16, 3.66, 13.54]` | 1.04 |
| Lower reading stair | `[1, 1.73, 1]`       | `[-0.3, 2.4, 8]`       | 1.09 |
| Sunlit crossing     | `[1.2, 1.65, 0.7]`   | `[0, 2.0, 6]`          | 1.09 |
| Staggered survey    | `[13, 12, 17]`       | `[0, 1.5, 13]`         | 1.09 |
| Reverse             | `[1.7, 4.47, 19.01]` | `[-0.7, 2.7, 8]`       | 1.09 |
| Detail              | `[0.92, 2.24, 5.81]` | `[-2.5, 3.7, 8.32]`    | 1.09 |

## Controls

Sparse edits override the values below. Fractions use 0–1, colour integers use packed sRGB. Zero removes optional motifs, windows and steps. See [the shared schema](../controls.ts) and [kit constraints](../README.md#interface-and-seams).

| Key            | Meaning                              | Allowed (step)   | Default   |
| -------------- | ------------------------------------ | ---------------- | --------- |
| `width`        | Interior width (m)                   | 4.6–13 (0.1)     | `5`       |
| `height`       | Floor to vault (m)                   | 3.8–11 (0.1)     | `5.9`     |
| `bays`         | Level landings                       | 2–9 (1)          | `4`       |
| `pitch`        | Landing length (m)                   | 3.8–6.5 (0.1)    | `3.8`     |
| `steps`        | Risers per flight                    | 0–18 (1)         | `6`       |
| `riser`        | Step rise (m)                        | 0.1–0.19 (0.005) | `0.15`    |
| `tread`        | Step run (m)                         | 0.26–0.48 (0.01) | `0.32`    |
| `rail`         | Stair parapet (m)                    | 0–0.95 (0.05)    | `0`       |
| `window`       | Glazed fraction of bay               | 0–0.68 (0.01)    | `0`       |
| `glassOpacity` | Glazing opacity                      | 0.08–0.95 (0.01) | `0.52`    |
| `spring`       | Arch rounding                        | 0.15–1 (0.05)    | `0.95`    |
| `pillar`       | Shaft radius (m)                     | 0.16–0.36 (0.01) | `0.3`     |
| `flutes`       | Vertical flutes                      | 0–14 (1)         | `10`      |
| `crown`        | Knee brace reach                     | 0–1 (0.05)       | `0.75`    |
| `pedestal`     | Plinth height (m)                    | 0.35–1.6 (0.05)  | `1.25`    |
| `reveal`       | Round-headed pier niche              | 0–1 (0.05)       | `1`       |
| `girths`       | Wall friezes                         | 0–5 (1)          | `0`       |
| `plaque`       | Relief medallion diameter (m)        | 0–1 (0.05)       | `0.95`    |
| `ribs`         | Ceiling slats per bay                | 0–14 (1)         | `0`       |
| `stars`        | Coffer rosettes across               | 0–12 (1)         | `0`       |
| `carpet`       | Carpet width fraction                | 0–0.88 (0.01)    | `0.63`    |
| `band`         | Inlaid carpet motif                  | 0–1 (0.05)       | `0`       |
| `roundel`      | Border rosette diameter              | 0–1 (0.05)       | `0`       |
| `lampHeight`   | Light centre (m)                     | 1.45–2.5 (0.05)  | `2.05`    |
| `lampSize`     | Bowl radius (m)                      | 0.08–0.23 (0.01) | `0.14`    |
| `tube`         | Luminous cylinder (m)                | 0.12–0.85 (0.01) | `0.58`    |
| `gain`         | Emitter gain                         | 0–3 (0.05)       | `1.35`    |
| `wash`         | Legacy field, hidden and ignored     | 0–1 (0.01)       | `0`       |
| `wall`         | Wall                                 | 000000–FFFFFF    | `#93887F` |
| `shaft`        | Shaft                                | 000000–FFFFFF    | `#9F9B96` |
| `rim`          | Dressed trim                         | 000000–FFFFFF    | `#948E81` |
| `metal`        | Bronze                               | 000000–FFFFFF    | `#776E5C` |
| `paving`       | Floor                                | 000000–FFFFFF    | `#6E757F` |
| `rug`          | Carpet                               | 000000–FFFFFF    | `#244FA9` |
| `ceiling`      | Soffit                               | 000000–FFFFFF    | `#4C443D` |
| `glass`        | Glass                                | 000000–FFFFFF    | `#355776` |
| `light`        | Diffuser                             | 000000–FFFFFF    | `#FFDFAC` |
| `polish`       | Stone polish                         | 0–1 (0.01)       | `0.47`    |
| `grain`        | Mineral grain                        | 0–1 (0.01)       | `0.42`    |
| `seed`         | Grain seed                           | 0–65535 (1)      | `177`     |
| `lod`          | Detail level                         | 0–2 (1)          | `0`       |
| `repeated`     | Stairs between all bays              | Boolean          | `true`    |
| `carpetStairs` | Carry carpet up steps                | Boolean          | `true`    |
| `left`         | First bay: −X outlet                 | Boolean          | `false`   |
| `right`        | First bay: +X outlet                 | Boolean          | `false`   |
| `sideDoor`     | Recessed side door                   | Boolean          | `false`   |
| `endDoor`      | Close far outlet                     | Boolean          | `false`   |
| `blindEnd`     | Solid dressed end wall               | Boolean          | `false`   |
| `paired`       | Two lamps per panel                  | Boolean          | `false`   |
| `cutaway`      | Remove roof and east wall in preview | Boolean          | `false`   |

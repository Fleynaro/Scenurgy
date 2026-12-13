# Jedi Temple · Window gallery

## HD inspection

![Paired columns and bronze ceiling motifs seen along the window gallery](../../hd/jedi-temple-window-gallery.jpg)

**Jedi Temple · Window gallery** · LOD 0 · 19,052 triangles · 13 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Corridor kit, algorithms and seams](../README.md) · [Builder](index.ts) · [Reference folder](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple/corridor-1)

Fourteen risers lead to an upper exit 2.17 m above the entrance. A pair of cut-glass arcades, circular stone borders, copper runner and patterned roof establish the main rhythm. The last level bay is solid-sided to admit its wall panels.

Models ID: `jedi-temple-window-gallery`. Dimensions are estimated from the reference. The first example sets the default. Read the sheets left to right, then top to bottom.

![Window gallery preset renders](presets.jpg)

- **Clerestory walk**: Tall glass, stepped balustrades and woven copper bands.
- **Evening passage**: A flat wing with amber sconces, no carpet and lower windows.
- **Twin vestibule**: Intersecting aisles, pale celadon trim, paired lanterns.
- **Garden stair cut**: Seven treads between courts and an open side portal.

## Visual inspection and cost

Reverse and detail views of the default at LOD0, then the default camera at LOD1 and LOD2.

![Reverse, detail, medium and far renders](inspection.jpg)

| LOD | Triangles | Render bytes | Draws | Parts | Slots | Contact faces |
| --- | --------- | ------------ | ----- | ----- | ----- | ------------- |
| 0   | 19052     | 1951432      | 12    | 822   | 762   | 1046          |
| 1   | 8602      | 754332       | 12    | 547   | 487   | 1046          |
| 2   | 4338      | 249324       | 11    | 423   | 367   | 1046          |

[Capture setup and local tests](../README.md#reproduce). XYZ positions in local metres.

| View             | Eye                   | Target               | FOV   |
| ---------------- | --------------------- | -------------------- | ----- |
| Clerestory walk  | `[3.56, 2.47, 1.74]`  | `[-0.52, 3.4, 19.2]` | 1.015 |
| Evening passage  | `[1, 2, 3]`           | `[-1, 2.7, 14]`      | 1.09  |
| Twin vestibule   | `[2.3, 1.8, 3]`       | `[-2.3, 2.1, 7]`     | 1.09  |
| Garden stair cut | `[13, 12, 15]`        | `[0, 1, 8]`          | 1.09  |
| Reverse          | `[3.85, 4.45, 29.25]` | `[-1, 2.5, 15]`      | 1.09  |
| Detail           | `[-2.74, 1.86, 1.1]`  | `[-5.0, 2.24, 4.5]`  | 1.09  |

## Controls

Sparse edits override the values below. Fractions use 0–1, colour integers use packed sRGB. Zero removes optional motifs, windows and steps. See [the shared schema](../controls.ts) and [kit constraints](../README.md#interface-and-seams).

| Key            | Meaning                              | Allowed (step)   | Default   |
| -------------- | ------------------------------------ | ---------------- | --------- |
| `width`        | Interior width (m)                   | 4.6–13 (0.1)     | `11.6`    |
| `height`       | Floor to vault (m)                   | 3.8–11 (0.1)     | `8.8`     |
| `bays`         | Level landings                       | 2–9 (1)          | `6`       |
| `pitch`        | Landing length (m)                   | 3.8–6.5 (0.1)    | `4.2`     |
| `steps`        | Risers per flight                    | 0–18 (1)         | `14`      |
| `riser`        | Step rise (m)                        | 0.1–0.19 (0.005) | `0.155`   |
| `tread`        | Step run (m)                         | 0.26–0.48 (0.01) | `0.34`    |
| `rail`         | Stair parapet (m)                    | 0–0.95 (0.05)    | `0.6`     |
| `window`       | Glazed fraction of bay               | 0–0.68 (0.01)    | `0.49`    |
| `glassOpacity` | Glazing opacity                      | 0.08–0.95 (0.01) | `0.78`    |
| `spring`       | Arch rounding                        | 0.15–1 (0.05)    | `0.95`    |
| `pillar`       | Shaft radius (m)                     | 0.16–0.36 (0.01) | `0.36`    |
| `flutes`       | Vertical flutes                      | 0–14 (1)         | `12`      |
| `crown`        | Knee brace reach                     | 0–1 (0.05)       | `0`       |
| `pedestal`     | Plinth height (m)                    | 0.35–1.6 (0.05)  | `1.15`    |
| `reveal`       | Round-headed pier niche              | 0–1 (0.05)       | `0.85`    |
| `girths`       | Wall friezes                         | 0–5 (1)          | `0`       |
| `plaque`       | Relief medallion diameter (m)        | 0–1 (0.05)       | `0.95`    |
| `ribs`         | Ceiling slats per bay                | 0–14 (1)         | `0`       |
| `stars`        | Coffer rosettes across               | 0–12 (1)         | `7`       |
| `carpet`       | Carpet width fraction                | 0–0.88 (0.01)    | `0.67`    |
| `band`         | Inlaid carpet motif                  | 0–1 (0.05)       | `1`       |
| `roundel`      | Border rosette diameter              | 0–1 (0.05)       | `1`       |
| `lampHeight`   | Light centre (m)                     | 1.45–2.5 (0.05)  | `1.85`    |
| `lampSize`     | Bowl radius (m)                      | 0.08–0.23 (0.01) | `0.14`    |
| `tube`         | Luminous cylinder (m)                | 0.12–0.85 (0.01) | `0.42`    |
| `gain`         | Emitter gain                         | 0–3 (0.05)       | `1.35`    |
| `wash`         | Legacy field, hidden and ignored     | 0–1 (0.01)       | `0`       |
| `wall`         | Wall                                 | 000000–FFFFFF    | `#C5BDBC` |
| `shaft`        | Shaft                                | 000000–FFFFFF    | `#E2D9CC` |
| `rim`          | Dressed trim                         | 000000–FFFFFF    | `#C9BDA9` |
| `metal`        | Bronze                               | 000000–FFFFFF    | `#5E5145` |
| `paving`       | Floor                                | 000000–FFFFFF    | `#BCB6AC` |
| `rug`          | Carpet                               | 000000–FFFFFF    | `#A57256` |
| `ceiling`      | Soffit                               | 000000–FFFFFF    | `#E7B978` |
| `glass`        | Glass                                | 000000–FFFFFF    | `#122844` |
| `light`        | Diffuser                             | 000000–FFFFFF    | `#FFE7B2` |
| `polish`       | Stone polish                         | 0–1 (0.01)       | `0.47`    |
| `grain`        | Mineral grain                        | 0–1 (0.01)       | `0.64`    |
| `seed`         | Grain seed                           | 0–65535 (1)      | `177`     |
| `lod`          | Detail level                         | 0–2 (1)          | `0`       |
| `repeated`     | Stairs between all bays              | Boolean          | `false`   |
| `carpetStairs` | Carry carpet up steps                | Boolean          | `false`   |
| `left`         | First bay: −X outlet                 | Boolean          | `false`   |
| `right`        | First bay: +X outlet                 | Boolean          | `false`   |
| `sideDoor`     | Recessed side door                   | Boolean          | `false`   |
| `endDoor`      | Close far outlet                     | Boolean          | `false`   |
| `blindEnd`     | Solid dressed end wall               | Boolean          | `false`   |
| `paired`       | Two lamps per panel                  | Boolean          | `true`    |
| `cutaway`      | Remove roof and east wall in preview | Boolean          | `false`   |

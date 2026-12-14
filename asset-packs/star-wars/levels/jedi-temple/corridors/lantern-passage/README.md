# Jedi Temple · Lantern passage

## HD inspection

![Bronze lanterns alternating with fluted pilasters in a short passage](../../hd/jedi-temple-lantern-passage.jpg)

**Jedi Temple · Lantern passage** · LOD 0 · 3,480 triangles · 9 draw calls in this view.

[Capture settings](../../hd-review.json) · [HD rendering notes](../../README.md#hd-inspection)

<!-- End of HD inspection -->

[Corridor kit, algorithms and seams](../README.md) · [Builder](index.ts) · [Reference folder](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple/corridor-4)

The first bay opens east. At the far end the illuminated wall and −X side door are physically closed; the door is not a fictitious exit. Clear blindEnd and endDoor to continue straight, or edit the opposite return independently.

Models ID: `jedi-temple-lantern-passage`. Dimensions are estimated from the reference. The first example sets the default. Read the sheets left to right, then top to bottom.

![Lantern passage preset renders](presets.jpg)

- **Lantern recess**: Recessed door panels and paired dark piers.
- **Quiet entrance**: Open continuation with soft white lights and warm limestone.
- **Portico crossing**: A taller branching passage with three rose glass lights.
- **Survey return**: An overhead look at a gilded elbow.

## Visual inspection and cost

Reverse and detail views of the default at LOD0, then the default camera at LOD1 and LOD2.

![Reverse, detail, medium and far renders](inspection.jpg)

| LOD | Triangles | Render bytes | Draws | Parts | Slots | Contact faces |
| --- | --------- | ------------ | ----- | ----- | ----- | ------------- |
| 0   | 3480      | 517264       | 9     | 235   | 208   | 472           |
| 1   | 1836      | 194856       | 9     | 180   | 153   | 472           |
| 2   | 994       | 55356        | 9     | 142   | 115   | 472           |

[Capture setup and local tests](../README.md#reproduce). XYZ positions in local metres.

| View             | Eye                  | Target               | FOV  |
| ---------------- | -------------------- | -------------------- | ---- |
| Lantern recess   | `[1.02, 1.77, 6.11]` | `[-0.6, 1.92, 10.5]` | 1.16 |
| Quiet entrance   | `[1.38, 1.65, 0.75]` | `[-0.35, 2.2, 5]`    | 1.09 |
| Portico crossing | `[1.5, 1.66, 3.7]`   | `[-2, 2.9, 15]`      | 1.09 |
| Survey return    | `[7, 5, 8]`          | `[0, 1, 4]`          | 1.09 |
| Reverse          | `[1.74, 1.62, 10.5]` | `[-1.2, 2.22, 4.5]`  | 1.09 |
| Detail           | `[0.13, 1.65, 0.78]` | `[2.4, 1.82, 2.7]`   | 1.09 |

## Controls

Sparse edits override the values below. Fractions use 0–1, colour integers use packed sRGB. Zero removes optional motifs, windows and steps. See [the shared schema](../controls.ts) and [kit constraints](../README.md#interface-and-seams).

| Key            | Meaning                              | Allowed (step)   | Default   |
| -------------- | ------------------------------------ | ---------------- | --------- |
| `width`        | Interior width (m)                   | 4.6–13 (0.1)     | `4.8`     |
| `height`       | Floor to vault (m)                   | 3.8–11 (0.1)     | `4.5`     |
| `bays`         | Level landings                       | 2–9 (1)          | `3`       |
| `pitch`        | Landing length (m)                   | 3.8–6.5 (0.1)    | `4`       |
| `steps`        | Risers per flight                    | 0–18 (1)         | `0`       |
| `riser`        | Step rise (m)                        | 0.1–0.19 (0.005) | `0.15`    |
| `tread`        | Step run (m)                         | 0.26–0.48 (0.01) | `0.32`    |
| `rail`         | Stair parapet (m)                    | 0–0.95 (0.05)    | `0`       |
| `window`       | Glazed fraction of bay               | 0–0.68 (0.01)    | `0`       |
| `glassOpacity` | Glazing opacity                      | 0.08–0.95 (0.01) | `0.52`    |
| `spring`       | Arch rounding                        | 0.15–1 (0.05)    | `0.95`    |
| `pillar`       | Shaft radius (m)                     | 0.16–0.36 (0.01) | `0.35`    |
| `flutes`       | Vertical flutes                      | 0–14 (1)         | `6`       |
| `crown`        | Knee brace reach                     | 0–1 (0.05)       | `0`       |
| `pedestal`     | Plinth height (m)                    | 0.35–1.6 (0.05)  | `0.6`     |
| `reveal`       | Round-headed pier niche              | 0–1 (0.05)       | `0`       |
| `girths`       | Wall friezes                         | 0–5 (1)          | `3`       |
| `plaque`       | Relief medallion diameter (m)        | 0–1 (0.05)       | `0`       |
| `ribs`         | Ceiling slats per bay                | 0–14 (1)         | `0`       |
| `stars`        | Coffer rosettes across               | 0–12 (1)         | `0`       |
| `carpet`       | Carpet width fraction                | 0–0.88 (0.01)    | `0`       |
| `band`         | Inlaid carpet motif                  | 0–1 (0.05)       | `0`       |
| `roundel`      | Border rosette diameter              | 0–1 (0.05)       | `0`       |
| `lampHeight`   | Light centre (m)                     | 1.45–2.5 (0.05)  | `2.05`    |
| `lampSize`     | Bowl radius (m)                      | 0.08–0.23 (0.01) | `0.19`    |
| `tube`         | Luminous cylinder (m)                | 0.12–0.85 (0.01) | `0.62`    |
| `gain`         | Emitter gain                         | 0–3 (0.05)       | `1.35`    |
| `wash`         | Legacy field, hidden and ignored     | 0–1 (0.01)       | `0`       |
| `wall`         | Wall                                 | 000000–FFFFFF    | `#897566` |
| `shaft`        | Shaft                                | 000000–FFFFFF    | `#675959` |
| `rim`          | Dressed trim                         | 000000–FFFFFF    | `#7B685B` |
| `metal`        | Bronze                               | 000000–FFFFFF    | `#47352E` |
| `paving`       | Floor                                | 000000–FFFFFF    | `#937463` |
| `rug`          | Carpet                               | 000000–FFFFFF    | `#8D5C45` |
| `ceiling`      | Soffit                               | 000000–FFFFFF    | `#55433D` |
| `glass`        | Glass                                | 000000–FFFFFF    | `#355776` |
| `light`        | Diffuser                             | 000000–FFFFFF    | `#FFCE86` |
| `polish`       | Stone polish                         | 0–1 (0.01)       | `0.47`    |
| `grain`        | Mineral grain                        | 0–1 (0.01)       | `0.55`    |
| `seed`         | Grain seed                           | 0–65535 (1)      | `177`     |
| `lod`          | Detail level                         | 0–2 (1)          | `0`       |
| `repeated`     | Stairs between all bays              | Boolean          | `false`   |
| `carpetStairs` | Carry carpet up steps                | Boolean          | `true`    |
| `left`         | First bay: −X outlet                 | Boolean          | `false`   |
| `right`        | First bay: +X outlet                 | Boolean          | `true`    |
| `sideDoor`     | Recessed side door                   | Boolean          | `true`    |
| `endDoor`      | Close far outlet                     | Boolean          | `false`   |
| `blindEnd`     | Solid dressed end wall               | Boolean          | `true`    |
| `paired`       | Two lamps per panel                  | Boolean          | `false`   |
| `cutaway`      | Remove roof and east wall in preview | Boolean          | `false`   |

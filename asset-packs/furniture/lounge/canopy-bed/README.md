# Four-poster bed

[Lounge](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A corniced overhead frame stands on four lathe-turned columns with independent finials and gathered corner drapes.

![Gallery: Manor](view.jpg)

![Gallery: Bare frame](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.canopy-bed`** and yields `furniture:kind.canopy-bed`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `rail`, `spindle`, `cornice`, `apron`, `slat`, `headboard`, `mattress`, `fold`, `pillow`, `welt`, `blanket`, `valance`, `curtain`, `finial`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 83 part nodes, 49 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Manor**: Carved high screen and a pleated canopy.
- **Bare frame**: Open light oak tester without cloth or finials.
- **Duchess**: Dark, tall and densely curtained.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Manor**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                   | Gallery default | Domain             | Step  |
| ---------- | ------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail           | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                 | `1.74`          | 1.21 to 2.44       | 0.01  |
| `height`   | Height (m)                | `2.28`          | 1.59 to 3.2        | 0.01  |
| `depth`    | Depth (m)                 | `2.2`           | 1.54 to 3.08       | 0.01  |
| `rounding` | Edge easing               | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain               | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock           | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss             | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear              | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast    | `0.5`           | 0 to 1             | 0.01  |
| `turn`     | Lathe bead relief         | `0.76`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper                | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge             | `1`             | 0.65 to 1.35       | 0.01  |
| `fabric`   | Upholstery                | `#e7d7ba`       | #000000 to #ffffff | 1     |
| `trim`     | Contrasting textile       | `#753746`       | #000000 to #ffffff | 1     |
| `metal`    | Fittings                  | `#ad8549`       | #000000 to #ffffff | 1     |
| `drape`    | Curtain width / bed width | `0.16`          | 0 to 0.32          | 0.01  |
| `folds`    | Pleats per corner         | `5`             | 2 to 9             | 1     |
| `roof`     | Valance drop / height     | `0.08`          | 0 to 0.18          | 0.01  |
| `finial`   | Finial height / height    | `0.056`         | 0 to 0.1           | 0.002 |
| `deck`     | Platform / height         | `0.18`          | 0.15 to 0.25       | 0.01  |
| `cover`    | Cover length / depth      | `0.62`          | 0 to 0.7           | 0.01  |
| `pillows`  | Pillows                   | `2`             | 0 to 4             | 1     |
| `panels`   | Tall head spindles        | `9`             | 3 to 15            | 1     |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 13680     | 8982     | 297648       | 67             | 5     | 18576                |
| Mid   | 4288      | 3350     | 106128       | 67             | 5     | 5824                 |
| Far   | 640       | 1098     | 30192        | 49             | 4     | 952                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "canopy-bed"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fcanopy-bed`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Four-poster bed · Manor · native Babylon HD](context.jpg)

**Four-poster bed · Manor** · 13,680 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

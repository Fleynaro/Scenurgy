# Plant stand

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A stepped spiral of cantilevered pot plates climbs a turned central trunk over a circular weighted base.

![Gallery: Conservatory](view.jpg)

![Gallery: Ladder](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.plant-stand`** and yields `furniture:kind.plant-stand`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `base`, `column`, `cap`, `tray`, `arm`, `brace`, `band`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 27 part nodes, 15 static contact proxies, 1 support ports and 4 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Conservatory**: Four spiral leaves with brass braces.
- **Ladder**: Six alternating shelves on a narrow frame.
- **Bay window**: Three broad low platforms.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Conservatory**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                    | Gallery default | Domain             | Step |
| ---------- | -------------------------- | --------------- | ------------------ | ---- |
| `lod`      | Geometry detail            | `near`          | near / mid / far   | n/a  |
| `width`    | Width (m)                  | `0.81`          | 0.56 to 1.14       | 0.01 |
| `height`   | Height (m)                 | `1.19`          | 0.83 to 1.67       | 0.01 |
| `depth`    | Depth (m)                  | `0.81`          | 0.56 to 1.14       | 0.01 |
| `rounding` | Edge easing                | `0.48`          | 0 to 1             | 0.01 |
| `wood`     | Frame stain                | `#60342a`       | #000000 to #ffffff | 1    |
| `inset`    | Secondary stock            | `#91503b`       | #000000 to #ffffff | 1    |
| `polish`   | Varnish gloss              | `0.78`          | 0 to 1             | 0.01 |
| `wear`     | Surface wear               | `0.05`          | 0 to 1             | 0.01 |
| `texture`  | Grain / weave contrast     | `0.5`           | 0 to 1             | 0.01 |
| `turn`     | Lathe bead relief          | `0.48`          | 0 to 1             | 0.01 |
| `taper`    | Foot taper                 | `0.38`          | 0 to 1             | 0.01 |
| `gauge`    | Support gauge              | `1`             | 0.65 to 1.35       | 0.01 |
| `metal`    | Fittings                   | `#ad8549`       | #000000 to #ffffff | 1    |
| `plates`   | Pot stations               | `4`             | 2 to 7             | 1    |
| `rotation` | Station angle (degrees)    | `137`           | 58 to 180          | 1    |
| `diameter` | Pot plate diameter / width | `0.36`          | 0.21 to 0.47       | 0.01 |
| `bottom`   | Lowest tray / height       | `0.29`          | 0.2 to 0.42        | 0.01 |
| `reach`    | Arm radius / width         | `0.3`           | 0.2 to 0.39        | 0.01 |
| `plinth`   | Foot diameter / width      | `0.57`          | 0.4 to 0.82        | 0.01 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 1968      | 1846     | 56112        | 19             | 3     | 3024                 |
| Mid   | 960       | 966      | 28944        | 19             | 3     | 1536                 |
| Far   | 316       | 356      | 10440        | 15             | 3     | 508                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "plant-stand"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fplant-stand`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Plant stand · Conservatory · native Babylon HD](context.jpg)

**Plant stand · Conservatory** · 1,968 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

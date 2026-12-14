# Sideboard

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A continuous buffet top spans an independently divided drawer strip and a bank of framed cupboards.

![Gallery: Buffet](view.jpg)

![Gallery: Dining hall](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.sideboard`** and yields `furniture:kind.sideboard`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `cheek`, `back`, `base`, `plinth`, `shelf`, `stile`, `rail`, `panel`, `liner`, `top`, `door`, `drawer`, `bottom`, `hinge`, `knob`, `boss`, `handle`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 77 part nodes, 35 static contact proxies, 1 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Buffet**: Raised doors and a three-drawer strip.
- **Dining hall**: Six doors and an open cupboard.
- **Minimal**: Pale twin doors and unsplit upper drawer.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Buffet**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                    | Gallery default | Domain             | Step  |
| ---------- | -------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail            | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                  | `1.94`          | 1.35 to 2.72       | 0.01  |
| `height`   | Height (m)                 | `0.96`          | 0.67 to 1.35       | 0.01  |
| `depth`    | Depth (m)                  | `0.57`          | 0.39 to 0.8        | 0.01  |
| `rounding` | Edge easing                | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain                | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock            | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss              | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear               | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast     | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                   | `#ad8549`       | #000000 to #ffffff | 1     |
| `bays`     | Cupboard leaves            | `4`             | 2 to 6             | 1     |
| `drawers`  | Top drawers                | `3`             | 1 to 5             | 1     |
| `angle`    | First door angle (degrees) | `0`             | 0 to 102           | 1     |
| `travel`   | Left drawer travel         | `0.22`          | 0 to 0.68          | 0.01  |
| `top`      | Drawer bank / height       | `0.21`          | 0.14 to 0.32       | 0.01  |
| `plinth`   | Plinth height / height     | `0.14`          | 0.08 to 0.2        | 0.01  |
| `stock`    | Stile stock (m)            | `0.029`         | 0.02 to 0.041      | 0.001 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 9072      | 6374     | 207408       | 59             | 3     | 12720                |
| Mid   | 3232      | 2678     | 83664        | 59             | 3     | 4576                 |
| Far   | 420       | 840      | 22680        | 35             | 2     | 564                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "sideboard"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fsideboard`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Sideboard · Buffet · native Babylon HD](context.jpg)

**Sideboard · Buffet** · 9,072 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

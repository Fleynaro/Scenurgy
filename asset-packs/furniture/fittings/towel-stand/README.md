# Floor towel stand

[Fittings](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A cascading run of round towel rails bridges matching end standards on two freestanding shoes.

![Gallery: Bath](view.jpg)

![Gallery: Guest room](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.towel-stand`** and yields `furniture:kind.towel-stand`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `foot`, `rail`, `stretcher`, `cap`, `post`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 24 part nodes, 12 static contact proxies, 2 support ports and 3 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Bath**: Three cascading brass rails.
- **Guest room**: Single bright bar over blackened oak.
- **Laundry**: Six staggered narrow rails.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Bath**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                      | Gallery default | Domain             | Step  |
| ---------- | ---------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail              | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                    | `0.74`          | 0.51 to 1.04       | 0.01  |
| `height`   | Height (m)                   | `1.04`          | 0.72 to 1.46       | 0.01  |
| `depth`    | Depth (m)                    | `0.42`          | 0.29 to 0.59       | 0.01  |
| `rounding` | Edge easing                  | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain                  | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock              | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss                | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear                 | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast       | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                     | `#ad8549`       | #000000 to #ffffff | 1     |
| `bars`     | Drying rails                 | `3`             | 1 to 6             | 1     |
| `fall`     | Total height drop / height   | `0.27`          | 0 to 0.42          | 0.01  |
| `spread`   | Bar spread / depth           | `0.72`          | 0.32 to 0.85       | 0.01  |
| `gauge`    | Rail radius (m)              | `0.017`         | 0.009 to 0.026     | 0.001 |
| `feet`     | Shoe width / width           | `0.1`           | 0.07 to 0.17       | 0.01  |
| `cap`      | Terminal projection / radius | `1.65`          | 0.5 to 2.4         | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 1296      | 1140     | 35136        | 18             | 3     | 2016                 |
| Mid   | 672       | 660      | 19872        | 18             | 3     | 1152                 |
| Far   | 180       | 234      | 6696         | 12             | 3     | 324                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "towel-stand"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Ftowel-stand`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Floor towel stand · Bath · native Babylon HD](context.jpg)

**Floor towel stand · Bath** · 1,296 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

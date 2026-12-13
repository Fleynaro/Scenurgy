# Bookcase

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A plinth, optional lower doors and independently divided bays support rows of open shelves.

![Gallery: Library](view.jpg)

![Gallery: Archive](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.bookcase`** and yields `furniture:kind.bookcase`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `cheek`, `back`, `base`, `plinth`, `stile`, `rail`, `divider`, `top`, `cornice`, `shelf`, `door`, `hinge`, `knob`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 44 part nodes, 24 static contact proxies, 1 support ports and 5 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Library**: Two columns, five shelves and a brass-fronted cupboard.
- **Archive**: Narrow open bays without lower doors.
- **Study**: One column over an open cabinet.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Library**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                    | Gallery default | Domain             | Step  |
| ----------- | -------------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail            | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)                  | `1.16`          | 0.81 to 1.63       | 0.01  |
| `height`    | Height (m)                 | `2.04`          | 1.42 to 2.86       | 0.01  |
| `depth`     | Depth (m)                  | `0.33`          | 0.23 to 0.47       | 0.01  |
| `rounding`  | Edge easing                | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain                | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock            | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss              | `0.78`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear               | `0.05`          | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast     | `0.5`           | 0 to 1             | 0.01  |
| `metal`     | Fittings                   | `#ad8549`       | #000000 to #ffffff | 1     |
| `rows`      | Open shelves               | `5`             | 1 to 8             | 1     |
| `bays`      | Vertical bays              | `2`             | 1 to 4             | 1     |
| `doors`     | Lower cupboard doors       | `2`             | 0 to 4             | 1     |
| `bank`      | Cupboard height / height   | `0.25`          | 0.14 to 0.4        | 0.01  |
| `opening`   | First door angle (degrees) | `0`             | 0 to 97            | 1     |
| `thickness` | Board stock (m)            | `0.026`         | 0.016 to 0.044     | 0.002 |
| `crown`     | Cornice drop / height      | `0.041`         | 0.01 to 0.08       | 0.001 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 5280      | 3612     | 118368       | 30             | 3     | 8832                 |
| Mid   | 1792      | 1436     | 45216        | 30             | 3     | 3008                 |
| Far   | 288       | 576      | 15552        | 24             | 2     | 468                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "bookcase"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fbookcase`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Bookcase · Library · native Babylon HD](context.jpg)

**Bookcase · Library** · 5,280 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

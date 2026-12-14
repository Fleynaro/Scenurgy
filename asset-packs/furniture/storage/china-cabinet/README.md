# China cabinet

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A shallow glazed vitrine with translucent shelves rises above a deeper two-door serving cupboard.

![Gallery: Display](view.jpg)

![Gallery: Porcelain](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.china-cabinet`** and yields `furniture:kind.china-cabinet`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `cheek`, `back`, `base`, `plinth`, `stile`, `rail`, `post`, `muntin`, `top`, `door`, `cornice`, `hinge`, `knob`, `shelf`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 64 part nodes, 33 static contact proxies, 1 support ports and 4 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Display**: Brass pulls and a partly opened vitrine.
- **Porcelain**: Pale tall case, three doors and narrow glass shelves.
- **Smoked**: Dark panel base, plain warm glass and single open door.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Display**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                   | Gallery default | Domain             | Step  |
| ---------- | ------------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail           | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)                 | `1.18`          | 0.82 to 1.66       | 0.01  |
| `height`   | Height (m)                | `2.07`          | 1.44 to 2.9        | 0.01  |
| `depth`    | Depth (m)                 | `0.56`          | 0.39 to 0.79       | 0.01  |
| `rounding` | Edge easing               | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain               | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock           | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss             | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear              | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast    | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings                  | `#ad8549`       | #000000 to #ffffff | 1     |
| `glass`    | Glazing                   | `#b7dcdd`       | #000000 to #ffffff | 1     |
| `base`     | Buffet / height           | `0.41`          | 0.31 to 0.52       | 0.01  |
| `shelves`  | Glass shelves             | `3`             | 1 to 6             | 1     |
| `doors`    | Vitrine doors             | `2`             | 1 to 4             | 1     |
| `angle`    | Vitrine opening (degrees) | `24`            | 0 to 98            | 1     |
| `bars`     | Transoms per door         | `2`             | 0 to 4             | 1     |
| `setback`  | Upper case / depth        | `0.69`          | 0.51 to 0.91       | 0.01  |
| `stock`    | Frame width (m)           | `0.031`         | 0.021 to 0.043     | 0.001 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 7908      | 5476     | 178872       | 49             | 4     | 12840                |
| Mid   | 2724      | 2244     | 70200        | 49             | 4     | 4424                 |
| Far   | 396       | 792      | 21384        | 33             | 3     | 552                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "china-cabinet"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fchina-cabinet`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![China cabinet · Display · native Babylon HD](context.jpg)

**China cabinet · Display** · 7,908 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

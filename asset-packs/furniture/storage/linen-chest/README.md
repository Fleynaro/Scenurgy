# Linen chest

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A full-length hinged lid opens over an empty blanket well with metal straps, hinges and paired end pulls.

![Gallery: Hope chest](view.jpg)

![Gallery: Dowry](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.linen-chest`** and yields `furniture:kind.linen-chest`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `bottom`, `back`, `cheek`, `boss`, `handle`, `hinge`, `band`, `plank`, `lid`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 38 part nodes, 21 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Hope chest**: Hand-fitted lid and brass straps.
- **Dowry**: Dark bronze-strapped closed strongbox.
- **Blankets**: An open painted chest with a plain lid.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Hope chest**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key        | Meaning                | Gallery default | Domain             | Step  |
| ---------- | ---------------------- | --------------- | ------------------ | ----- |
| `lod`      | Geometry detail        | `near`          | near / mid / far   | n/a   |
| `width`    | Width (m)              | `1.26`          | 0.88 to 1.77       | 0.01  |
| `height`   | Height (m)             | `0.6`           | 0.42 to 0.84       | 0.01  |
| `depth`    | Depth (m)              | `0.58`          | 0.4 to 0.82        | 0.01  |
| `rounding` | Edge easing            | `0.48`          | 0 to 1             | 0.01  |
| `wood`     | Frame stain            | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`    | Secondary stock        | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`   | Varnish gloss          | `0.78`          | 0 to 1             | 0.01  |
| `wear`     | Surface wear           | `0.05`          | 0 to 1             | 0.01  |
| `texture`  | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01  |
| `metal`    | Fittings               | `#ad8549`       | #000000 to #ffffff | 1     |
| `turn`     | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01  |
| `taper`    | Foot taper             | `0.38`          | 0 to 1             | 0.01  |
| `gauge`    | Support gauge          | `1`             | 0.65 to 1.35       | 0.01  |
| `opening`  | Lid angle (degrees)    | `34`            | 0 to 105           | 1     |
| `bands`    | Metal straps           | `3`             | 0 to 6             | 1     |
| `foot`     | Foot height / height   | `0.16`          | 0.08 to 0.26       | 0.01  |
| `planks`   | Front planks           | `4`             | 2 to 8             | 1     |
| `stock`    | Panel thickness (m)    | `0.034`         | 0.018 to 0.044     | 0.002 |
| `grip`     | Pull length / depth    | `0.31`          | 0.18 to 0.56       | 0.01  |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 4224      | 2934     | 95760        | 27             | 3     | 6144                 |
| Mid   | 1472      | 1222     | 38160        | 27             | 3     | 2112                 |
| Far   | 300       | 432      | 12168        | 21             | 3     | 348                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "linen-chest"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Flinen-chest`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Linen chest · Hope chest · native Babylon HD](context.jpg)

**Linen chest · Hope chest** · 4,224 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

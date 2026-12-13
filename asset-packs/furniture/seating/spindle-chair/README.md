# Spindle dining chair

[Seating](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A bow crest follows the individually turned fan spindles above an oval plank seat.

![Gallery: Windsor](view.jpg)

![Gallery: Country ash](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.spindle-chair`** and yields `furniture:kind.spindle-chair`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `crest`, `spindle`, `stretcher`, `brace`, `seat`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 36 part nodes, 29 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Windsor**: Turned legs and nine slender sticks.
- **Country ash**: Broad bow with many close uprights.
- **Black lacquer**: Low crest, straight fan and fine tapered legs.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Windsor**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key         | Meaning                | Gallery default | Domain             | Step  |
| ----------- | ---------------------- | --------------- | ------------------ | ----- |
| `lod`       | Geometry detail        | `near`          | near / mid / far   | n/a   |
| `width`     | Width (m)              | `0.5`           | 0.35 to 0.7        | 0.01  |
| `height`    | Height (m)             | `0.94`          | 0.65 to 1.32       | 0.01  |
| `depth`     | Depth (m)              | `0.46`          | 0.32 to 0.65       | 0.01  |
| `rounding`  | Edge easing            | `0.48`          | 0 to 1             | 0.01  |
| `wood`      | Frame stain            | `#884a2d`       | #000000 to #ffffff | 1     |
| `inset`     | Secondary stock        | `#bc7950`       | #000000 to #ffffff | 1     |
| `polish`    | Varnish gloss          | `0.43`          | 0 to 1             | 0.01  |
| `wear`      | Surface wear           | `0.1`           | 0 to 1             | 0.01  |
| `texture`   | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01  |
| `turn`      | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01  |
| `taper`     | Foot taper             | `0.38`          | 0 to 1             | 0.01  |
| `gauge`     | Support gauge          | `1`             | 0.65 to 1.35       | 0.01  |
| `spindles`  | Fan spindles           | `9`             | 4 to 15            | 1     |
| `crown`     | Bow rise / back        | `0.32`          | 0.02 to 0.65       | 0.01  |
| `lean`      | Back sweep / rise      | `0.13`          | 0 to 0.32          | 0.01  |
| `splay`     | Leg spread / rise      | `0.11`          | 0 to 0.22          | 0.01  |
| `seat`      | Seat height / height   | `0.48`          | 0.38 to 0.58       | 0.01  |
| `thickness` | Plank thickness (m)    | `0.044`         | 0.026 to 0.07      | 0.002 |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 4496      | 3050     | 100176       | 29             | 2     | 5936                 |
| Mid   | 1472      | 1274     | 39408        | 29             | 2     | 1856                 |
| Far   | 476       | 544      | 15912        | 29             | 2     | 572                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "spindle-chair"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fspindle-chair`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Spindle dining chair · Windsor · native Babylon HD](context.jpg)

**Spindle dining chair · Windsor** · 4,496 triangles.

[HD settings and reproduction](../../README.md#native-models-review)

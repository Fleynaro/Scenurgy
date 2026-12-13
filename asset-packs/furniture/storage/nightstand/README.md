# Nightstand

[Storage](../README.md) · [Builder](index.ts) · [Construction and verification contract](../../catalog/README.md)

A single floating drawer above an open shelf sits between four tall tapered nightstand legs.

![Gallery: Bedside](view.jpg)

![Gallery: Hotel](alternate.jpg)

## Construction and use

This provider owns **`furniture:make.nightstand`** and yields `furniture:kind.nightstand`. The builder expands dimensioned members in a right-handed metre frame (+Y up, +Z front). The nominal width, height and depth describe the main body; use the measured construction bounds for clearance. Place the base on Y = 0; no wall constraint is implied.

Default visible component families: `leg`, `lip`, `base`, `back`, `cheek`, `panel`, `liner`, `top`, `drawer`, `bottom`, `shelf`, `knob`. Each repeated occurrence owns a separate surface slot. The nominal recipe has 31 part nodes, 16 static contact proxies, 4 support ports and 1 optional reference datums. These are not a simulation of articulated use or damage. See the [workshop](../../catalog/workshop.ts) for assembly, material assignment and contact policy.

### Editable examples

- **Bedside**: Knob pull and a single open lower tray.
- **Hotel**: Two light shelves and a wide brushed pull.
- **Cottage**: Dark painted frame with raised backstop.

The images above are actual Gallery renders of the first two examples at near detail. The worker receives numeric assignments, never a preset label. Mix individual dimensions and finish controls; there is no seed-dependent branch.

### Controls

Values below are for **Bedside**, not a forced palette. Distances are metres where indicated; unlabelled ratios and strengths are dimensionless. RGB values are packed sRGB8.

| Key          | Meaning                | Gallery default | Domain             | Step  |
| ------------ | ---------------------- | --------------- | ------------------ | ----- |
| `lod`        | Geometry detail        | `near`          | near / mid / far   | n/a   |
| `width`      | Width (m)              | `0.49`          | 0.34 to 0.69       | 0.01  |
| `height`     | Height (m)             | `0.62`          | 0.43 to 0.87       | 0.01  |
| `depth`      | Depth (m)              | `0.43`          | 0.3 to 0.61        | 0.01  |
| `rounding`   | Edge easing            | `0.48`          | 0 to 1             | 0.01  |
| `wood`       | Frame stain            | `#60342a`       | #000000 to #ffffff | 1     |
| `inset`      | Secondary stock        | `#91503b`       | #000000 to #ffffff | 1     |
| `polish`     | Varnish gloss          | `0.78`          | 0 to 1             | 0.01  |
| `wear`       | Surface wear           | `0.05`          | 0 to 1             | 0.01  |
| `texture`    | Grain / weave contrast | `0.5`           | 0 to 1             | 0.01  |
| `metal`      | Fittings               | `#ad8549`       | #000000 to #ffffff | 1     |
| `turn`       | Lathe bead relief      | `0.48`          | 0 to 1             | 0.01  |
| `taper`      | Foot taper             | `0.38`          | 0 to 1             | 0.01  |
| `gauge`      | Support gauge          | `1`             | 0.65 to 1.35       | 0.01  |
| `open`       | Drawer travel          | `0.27`          | 0 to 0.74          | 0.01  |
| `lift`       | Shelf / height         | `0.21`          | 0.11 to 0.38       | 0.01  |
| `face`       | Drawer depth / height  | `0.27`          | 0.18 to 0.36       | 0.01  |
| `rim`        | Backstop / height      | `0.045`         | 0 to 0.13          | 0.005 |
| `grip`       | Pull span / width      | `0`             | 0 to 0.4           | 0.01  |
| `shelfCount` | Open shelves           | `1`             | 1 to 2             | 1     |

### Measured geometry

Actual default SDK buffers. Sweep peak includes all named examples, both endpoints, opposite alternating extremes and four non-preset combinations. Lower detail reuses the same ports and collider inventory. Small fittings may lose their optical hits when omitted.

| Level | Triangles | Vertices | Buffer bytes | Surface ranges | Draws | Sweep peak triangles |
| ----- | --------- | -------- | ------------ | -------------- | ----- | -------------------- |
| Near  | 3696      | 2420     | 80256        | 18             | 3     | 3792                 |
| Mid   | 1152      | 900      | 28512        | 18             | 3     | 1248                 |
| Far   | 208       | 360      | 9888         | 16             | 2     | 220                  |

Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts -t "nightstand"` from the repository root. For the frame, start `npm run dev` and open `/models.html?model=furniture%2Fnightstand`. Select the example, Studio at 1.10, grid off, Perspective, and wait for a complete paint. The [pack notes](../../catalog/README.md) document the camera, supported guarantees and exclusions.

## Native Models review

![Nightstand · Bedside · native Babylon HD](context.jpg)

**Nightstand · Bedside** · 3,696 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
